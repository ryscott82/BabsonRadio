import { redirect } from 'next/navigation'

// Posters and posts are one page now: the poster maker.
export default function Page() { redirect('/admin/poster-maker') }
