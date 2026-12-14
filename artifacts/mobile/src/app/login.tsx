import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { Button, Card, Field, H1, P, Screen, Small } from '@/components/ui';

export default function Login() {
  const { signIn } = useAuth();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setError(null);
    try { await signIn(name, password); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ height: 40 }} />
        <H1>Noskov Fitness</H1>
        <P mute>Sign in with your first name and the password you use on the web app.</P>
        <Card>
          <Field label="First name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="username" textContentType="username" returnKeyType="next" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={go} />
          {error ? <P style={{ color: '#B3261E' }}>{error}</P> : null}
          <Button title="Sign in" onPress={go} busy={busy} disabled={!name.trim() || !password} />
        </Card>
        <Small>Family alpha. Email sign-in comes before members join.</Small>
      </Screen>
    </KeyboardAvoidingView>
  );
}
