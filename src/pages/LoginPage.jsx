// Tela de login / cadastro (Supabase Auth, e-mail + senha). Substitui o redirect de login do Base44.
import { useState } from 'react';
import { Beef } from 'lucide-react';
import { toast } from 'sonner';
import AuthLayout from '@/components/AuthLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { base44 } from '@/api/supabaseClient';

const MENSAGENS = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'Email not confirmed': 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).',
  'User already registered': 'Este e-mail já está cadastrado. Faça login.',
};

function traduzir(error) {
  const msg = error?.message || '';
  if (MENSAGENS[msg]) return MENSAGENS[msg];
  if (/at least 6 characters/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/rate limit/i.test(msg)) return 'Muitas tentativas. Aguarde um pouco e tente de novo.';
  return msg || 'Não foi possível concluir. Tente novamente.';
}

export default function LoginPage() {
  const [modo, setModo] = useState('entrar'); // 'entrar' | 'cadastrar'
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState('');

  const enviar = async (e) => {
    e.preventDefault();
    setAviso('');
    setCarregando(true);
    try {
      if (modo === 'entrar') {
        await base44.auth.signIn(email.trim(), senha);
      } else {
        const { session } = await base44.auth.signUp(email.trim(), senha, nome.trim());
        if (!session) {
          setAviso('Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme e depois faça login.');
          setModo('entrar');
        } else {
          toast.success('Conta criada!');
        }
      }
    } catch (error) {
      toast.error(traduzir(error));
    }
    setCarregando(false);
  };

  const cadastrando = modo === 'cadastrar';

  return (
    <AuthLayout
      icon={Beef}
      title="MercuEscala"
      subtitle={cadastrando ? 'Crie sua conta' : 'Entre para acessar a escala'}
      footer={
        <button
          type="button"
          className="text-primary font-medium hover:underline"
          onClick={() => {
            setModo(cadastrando ? 'entrar' : 'cadastrar');
            setAviso('');
          }}
        >
          {cadastrando ? 'Já tem conta? Entrar' : 'Não tem conta? Cadastre-se'}
        </button>
      }
    >
      <form onSubmit={enviar} className="space-y-4">
        {aviso && <p className="text-sm text-foreground bg-muted rounded-lg p-3">{aviso}</p>}
        {cadastrando && (
          <div className="space-y-2">
            <Label htmlFor="nome">Nome</Label>
            <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" autoComplete="name" />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@exemplo.com"
            autoComplete="email"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="senha">Senha</Label>
          <Input
            id="senha"
            type="password"
            required
            minLength={6}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="••••••"
            autoComplete={cadastrando ? 'new-password' : 'current-password'}
          />
        </div>
        <Button type="submit" className="w-full" disabled={carregando}>
          {carregando ? 'Aguarde...' : cadastrando ? 'Criar conta' : 'Entrar'}
        </Button>
      </form>
    </AuthLayout>
  );
}
