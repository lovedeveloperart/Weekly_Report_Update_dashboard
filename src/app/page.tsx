import { redirect } from 'next/navigation';

/** Everyone lands on /weekly; the weekly page chooses Live vs Latest Published by role (Viewer Option A). */
export default function RootPage() {
  redirect('/weekly');
}
