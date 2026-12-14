import { signOut } from '@/app/actions';

export default function SignOutButton() {
  return <form action={signOut}><button className="sign-out-button">Sign out</button></form>;
}
