import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { loadRoster, rosterNames } from '@/lib/supabase/roster';
import { signPathsFromRlsRows } from '@/lib/supabase/signed-urls';
import { getBangkokIsoWeek, recentWeekKeys } from '@/lib/domain/iso-week';
import { isMeetingModeRequest, leadershipOnly } from '@/lib/meeting-mode-server';
import type { CycleDefinition, CycleEntity, EnabledModules, Profile, RoutineRun, RoutineTemplate, Workstream } from '@/types/database';
import { CommentsThread } from '@/components/comments/comments-thread';
import { CycleMatrixTab } from '@/components/cycles/cycle-matrix-tab';
import { DeliverablesGallery, type GalleryDeliverable } from '@/components/deliverables/deliverables-gallery';
import { WeeklyRoutineTab } from '@/components/routines/weekly-routine-tab';
import { EditorialCard } from '@/components/ui/editorial-card';
import { IssuesBlockersTab } from '@/components/workstreams/issues-blockers-tab';
import { MilestonesTasksTab } from '@/components/workstreams/milestones-tasks-tab';
import { WorkstreamTabs, type WorkstreamTab } from '@/components/workstreams/workstream-tabs';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return { title: (await params).slug };
}

/** Tabbed workstream workspace; tabs follow enabled_modules (editorial-design-system.md §5.3). */
export default async function WorkstreamDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect('/login');

  const { data: wsRow } = await supabase.from('workstreams').select('*').eq('slug', slug).maybeSingle();
  if (!wsRow) notFound();
  const ws = wsRow as unknown as Workstream;
  const modules = ws.enabled_modules as EnabledModules;
  const weekKey = getBangkokIsoWeek().weekKey;
  const weeks = recentWeekKeys(weekKey, 12);

  const [profileRes, roleRes, roster, allWs, msRes, taskRes, issueRes, delivRes, commentRes, tplRes, runRes, cycleRes, entityRes] = await Promise.all([
    supabase.from('profiles').select('id, role, full_name, viewer_tier').eq('id', auth.user.id).single(),
    supabase.rpc('current_user_role'),
    loadRoster(supabase),
    supabase.from('workstreams').select('slug, name').neq('status', 'archived').order('sort_order'),
    supabase.from('milestones').select('id, title, status, progress_percent, target_date, visibility, sort_order, manual_progress').eq('workstream_id', ws.id),
    supabase.from('tasks').select('id, title, status, carry_over_count, visibility, milestone_id, owner_id, due_date, description').eq('workstream_id', ws.id).order('created_at'),
    supabase
      .from('issues')
      .select('id, title, status, severity, category, waiting_on, opened_at, carry_over_count, visibility, resolution_note, resolved_at, owner_id, description')
      .eq('workstream_id', ws.id),
    supabase
      .from('deliverables')
      .select('id, workstream_id, title, caption, deliverable_type, image_path, before_image_path, external_url, week_key, is_featured, visibility, captured_in_snapshot_id, created_by, created_at')
      .eq('workstream_id', ws.id)
      .order('created_at', { ascending: false }),
    supabase.from('comments').select('id, author_id, body, visibility, is_followup_flag, is_resolved, created_at').eq('target_type', 'workstream').eq('target_id', ws.id).order('created_at'),
    modules.weekly_routine
      ? supabase.from('routine_templates').select('*').eq('workstream_id', ws.id).eq('is_active', true).order('created_at').limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    modules.weekly_routine
      ? supabase.from('routine_runs').select('*').eq('workstream_id', ws.id).in('week_key', weeks)
      : Promise.resolve({ data: [] }),
    modules.cycle_matrix
      ? supabase.from('cycle_definitions').select('id, name, is_active, stages, sort_order').eq('workstream_id', ws.id).order('sort_order').order('created_at')
      : Promise.resolve({ data: [] }),
    modules.cycle_matrix ? supabase.from('cycle_entities').select('*').eq('workstream_id', ws.id) : Promise.resolve({ data: [] }),
  ]);

  const role = roleRes.data as string | null;
  // Meeting Mode: drop team_internal rows on the server so they never reach the browser.
  const meeting = await isMeetingModeRequest();
  const canEdit = role === 'admin' || role === 'editor';
  const names = rosterNames(roster);
  const deliverables = leadershipOnly(delivRes.data as GalleryDeliverable[], meeting);
  const signedUrls = await signPathsFromRlsRows(deliverables.flatMap((d) => [d.image_path, d.before_image_path]));
  const tasks = leadershipOnly(taskRes.data, meeting);
  const issues = leadershipOnly(issueRes.data, meeting);
  const liveList = allWs.data ?? [];
  const idx = liveList.findIndex((w) => w.slug === ws.slug);
  const profile = profileRes.data as Pick<Profile, 'id' | 'role' | 'full_name' | 'viewer_tier'>;

  const tabs: WorkstreamTab[] = [
    {
      key: 'overview',
      label: 'Overview & Deliverables',
      content: (
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 lg:grid-cols-[8fr_4fr]">
            <EditorialCard eyebrow="Overview" title={ws.current_phase || 'ภาพรวม'}>
              <p className="max-w-[68ch] whitespace-pre-wrap text-[14px] leading-[1.65] text-ink-secondary">{ws.description || '—'}</p>
              <div className="mt-4 flex items-center gap-3">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-inset">
                  <span className="block h-full bg-accent" style={{ width: `${ws.progress_percent}%` }} />
                </span>
                <span className="font-mono text-[20px] font-semibold tabular-nums text-ink-primary">{ws.progress_percent}%</span>
              </div>
            </EditorialCard>
            <EditorialCard eyebrow="Details" title="ข้อมูลโปรเจกต์">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px] leading-[1.5]">
                <dt className="text-ink-tertiary">Owner</dt>
                <dd className="text-ink-primary">{ws.owner_id ? (names[ws.owner_id] ?? '—') : '—'}</dd>
                <dt className="text-ink-tertiary">Modules</dt>
                <dd className="flex flex-wrap gap-1">
                  {(['weekly_routine', 'cycle_matrix'] as const)
                    .filter((k) => modules[k])
                    .map((k) => (
                      <span key={k} className="rounded-[4px] border border-accent-border bg-accent-tint px-1.5 text-[12px] text-accent">
                        {k === 'weekly_routine' ? 'Weekly Routine' : 'Cycle Matrix'}
                      </span>
                    ))}
                </dd>
                <dt className="text-ink-tertiary">งานสัปดาห์นี้</dt>
                <dd className="font-mono tabular-nums text-ink-primary">{tasks.filter((t) => ['todo', 'in_progress', 'blocked'].includes(t.status)).length}</dd>
                <dt className="text-ink-tertiary">ปัญหาเปิดอยู่</dt>
                <dd className="font-mono tabular-nums text-ink-primary">{issues.filter((i) => i.status !== 'resolved').length}</dd>
              </dl>
            </EditorialCard>
          </div>
          <DeliverablesGallery
            deliverables={deliverables}
            signedUrls={signedUrls}
            workstreams={[{ id: ws.id, name: ws.name }]}
            creatorNames={names}
            canEdit={canEdit && ws.status !== 'archived'}
            isAdmin={role === 'admin'}
            defaultWorkstreamId={ws.id}
            currentWeekKey={weekKey}
            weekOptions={recentWeekKeys(weekKey, 5).reverse()}
          />
          <EditorialCard eyebrow="Comments" title="ความเห็นและการตัดสินใจ">
            <CommentsThread
              targetType="workstream"
              targetId={ws.id}
              workstreamId={ws.id}
              comments={leadershipOnly(commentRes.data, meeting) as never}
              roster={roster}
              currentProfile={profile}
            />
          </EditorialCard>
        </div>
      ),
    },
    {
      key: 'tasks',
      label: 'Milestones & Tasks',
      count: tasks.filter((t) => t.status !== 'backlog').length,
      content: (
        <MilestonesTasksTab
          workstreamId={ws.id}
          workstreamStatus={ws.status}
          milestones={leadershipOnly(msRes.data, meeting) as never}
          tasks={tasks as never}
          roster={roster}
          canEdit={canEdit && ws.status !== 'archived'}
        />
      ),
    },
    {
      key: 'issues',
      label: 'Issues & Blockers',
      count: issues.filter((i) => i.status !== 'resolved').length,
      content: <IssuesBlockersTab workstreamId={ws.id} issues={issues as never} roster={roster} canEdit={canEdit && ws.status !== 'archived'} />,
    },
  ];
  if (modules.weekly_routine) {
    tabs.push({
      key: 'routine',
      label: 'Weekly Routine Log',
      content: (
        <WeeklyRoutineTab
          workstreamId={ws.id}
          template={tplRes.data as unknown as RoutineTemplate | null}
          runs12w={leadershipOnly(runRes.data as { visibility: string }[], meeting) as unknown as RoutineRun[]}
          currentWeekKey={weekKey}
          canEdit={canEdit && ws.status !== 'archived'}
          names={names}
        />
      ),
    });
  }
  if (modules.cycle_matrix) {
    tabs.push({
      key: 'cycle',
      label: 'Cycle Matrix',
      content: (
        <CycleMatrixTab
          workstreamId={ws.id}
          cycles={(cycleRes.data ?? []) as unknown as CycleDefinition[]}
          entities={leadershipOnly(entityRes.data as { visibility: string }[], meeting) as unknown as CycleEntity[]}
          canEdit={canEdit && ws.status !== 'archived'}
          names={names}
        />
      ),
    });
  }

  return (
    <WorkstreamTabs
      workstream={ws}
      ownerName={ws.owner_id ? (names[ws.owner_id] ?? null) : null}
      tabs={tabs}
      canEdit={canEdit}
      isAdmin={role === 'admin'}
      neighbours={{ prev: idx > 0 ? liveList[idx - 1].slug : null, next: idx >= 0 && idx < liveList.length - 1 ? liveList[idx + 1].slug : null }}
    />
  );
}
