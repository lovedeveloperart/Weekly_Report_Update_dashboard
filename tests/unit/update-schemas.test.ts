import { describe, it, expect } from 'vitest';
import {
  createTaskSchema,
  updateTaskSchema,
  createIssueSchema,
  updateIssueSchema,
  workstreamSchema,
  updateWorkstreamSchema,
  milestoneSchema,
  updateMilestoneSchema,
} from '@/lib/validation/schemas';

const id = '10000000-0000-4000-8000-000000000001';
const ws = '10000000-0000-4000-8000-000000000002';

describe('Partial updates never inject defaults (regression: reorder wiped workstreams, status change leaked team_internal)', () => {
  it('workstream update keeps only the fields that were sent', () => {
    expect(updateWorkstreamSchema.parse({ id, sort_order: 3 })).toEqual({ id, sort_order: 3 });
  });

  it('task status change does not reset visibility or other fields', () => {
    expect(updateTaskSchema.parse({ id, workstream_id: ws, status: 'todo' })).toEqual({ id, workstream_id: ws, status: 'todo' });
  });

  it('issue resolve does not reset visibility, severity or category', () => {
    expect(updateIssueSchema.parse({ id, workstream_id: ws, status: 'resolved', resolution_note: 'ok' })).toEqual({
      id,
      workstream_id: ws,
      status: 'resolved',
      resolution_note: 'ok',
    });
  });

  it('milestone update keeps only the fields that were sent', () => {
    expect(updateMilestoneSchema.parse({ id, workstream_id: ws, title: 'X' })).toEqual({ id, workstream_id: ws, title: 'X' });
  });

  it('create schemas still apply defaults', () => {
    expect(createTaskSchema.parse({ workstream_id: ws, title: 'T' })).toMatchObject({ status: 'todo', visibility: 'leadership_visible' });
    expect(createIssueSchema.parse({ workstream_id: ws, title: 'I', category: 'bug' })).toMatchObject({ status: 'open', severity: 'medium' });
    expect(workstreamSchema.parse({ slug: 'a', name: 'A' })).toMatchObject({ status: 'active', health: 'on_track' });
    expect(milestoneSchema.parse({ workstream_id: ws, title: 'M' })).toMatchObject({ status: 'planned', visibility: 'leadership_visible' });
  });
});
