import { AuthFrame } from '@/components/auth/auth-frame';
import { LoginForm } from '@/components/auth/login-form';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { step } = await searchParams;
  return (
    <AuthFrame>
      <LoginForm initialStep={step === 'totp' ? 'totp' : 'password'} />
    </AuthFrame>
  );
}
