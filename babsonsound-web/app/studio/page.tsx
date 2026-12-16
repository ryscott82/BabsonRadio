import { redirect } from 'next/navigation'

/** Studio is the profile desk (click your picture). The old Members address, /members, still works. */
export default function StudioPage() { redirect('/profile') }
