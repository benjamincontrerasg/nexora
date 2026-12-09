import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth.store';
import { Shield, Lock, Mail, ArrowRight, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, register, isLoading, error, notice, clearError } = useAuthStore();
  const [isRegistering, setIsRegistering] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const success = isRegistering
      ? await register(name, email, password)
      : await login(email, password);
    if (success) {
      if (isRegistering) {
        setIsRegistering(false);
        setPassword('');
        return;
      }
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen bg-bg-surface flex flex-col justify-center items-center p-4">
      {/* Background radial glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-fg-brand/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        {/* Brand header */}
        <div className="text-center mb-8">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-[12px] bg-[#08090a] border border-[rgba(255,255,255,0.08)] p-2 shadow-xl shadow-[rgba(228,242,34,0.1)] mb-3">
            <img
              src="/nexora-logo.png"
              alt="NEXORA Logo"
              className="h-full w-full object-contain filter drop-shadow select-none"
            />
          </div>
          <h1 className="text-title font-[510] text-[#ffffff] tracking-tight">NEXORA Platform</h1>
          <p className="text-caption text-fg-secondary mt-1">
            Orquestación multi-agente Zero-Trust y seguridad RBAC
          </p>
        </div>

        {/* Card */}
        <div className="rounded-[12px] border border-border-default bg-bg-card p-6 shadow-2xl backdrop-blur-sm">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-border-default">
            <div>
              <h2 className="text-subtitle font-[510] text-[#ffffff]">
                {isRegistering ? 'Crear Cuenta' : 'Iniciar Sesión'}
              </h2>
              <p className="text-caption text-fg-secondary">
                {isRegistering ? 'Solicita una cuenta; requiere aprobación administrativa' : 'Accede a la consola de control'}
              </p>
            </div>
            <Badge variant="outline" className="border-border-brand text-fg-brand text-caption">
              RBAC v1.0
            </Badge>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-[6px] bg-bg-error-subtle border border-border-error/40 text-caption text-fg-error flex items-start justify-between">
              <span>{error}</span>
              <button onClick={clearError} className="text-fg-secondary hover:text-fg-primary cursor-pointer">
                ×
              </button>
            </div>
          )}

          {notice && (
            <div role="status" className="mb-4 p-3 rounded-[6px] bg-bg-success-subtle border border-fg-success/30 text-caption text-fg-success">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegistering && (
              <div>
                <label className="block text-caption font-medium text-fg-secondary mb-1.5">
                  Nombre
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-fg-secondary" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                    autoComplete="name"
                    placeholder="Tu nombre"
                    className="w-full rounded-[6px] border border-border-default bg-[rgba(255,255,255,0.02)] pl-10 pr-3 py-2 text-body text-fg-primary focus:border-border-brand focus:outline-none placeholder:text-[#62666d]"
                  />
                </div>
              </div>
            )}
            <div>
              <label className="block text-caption font-medium text-fg-secondary mb-1.5">
                Correo Electrónico
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-fg-secondary" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="admin@nexora.dev"
                  className="w-full rounded-[6px] border border-border-default bg-[rgba(255,255,255,0.02)] pl-10 pr-3 py-2 text-body text-fg-primary focus:border-border-brand focus:outline-none placeholder:text-[#62666d]"
                />
              </div>
            </div>

            <div>
              <label className="block text-caption font-medium text-fg-secondary mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-fg-secondary" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={isRegistering ? 12 : 6}
                  autoComplete={isRegistering ? 'new-password' : 'current-password'}
                  placeholder="••••••••"
                  className="w-full rounded-[6px] border border-border-default bg-[rgba(255,255,255,0.02)] pl-10 pr-3 py-2 text-body text-fg-primary focus:border-border-brand focus:outline-none placeholder:text-[#62666d]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 rounded-[6px] bg-bg-brand py-2.5 px-4 text-body font-[510] text-[#ffffff] hover:brightness-110 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
            >
              {isLoading ? (
                <span>{isRegistering ? 'Creando cuenta...' : 'Autenticando...'}</span>
              ) : (
                <>
                  <span>{isRegistering ? 'Crear cuenta' : 'Ingresar a la Plataforma'}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {isRegistering && (
            <p className="mt-4 text-caption text-fg-secondary text-center">
              Las cuentas nuevas esperan aprobación de un administrador antes de acceder al espacio de trabajo.
            </p>
          )}

          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={() => { setIsRegistering((value) => !value); clearError(); }}
              className="text-caption text-fg-brand hover:underline cursor-pointer"
            >
              {isRegistering ? '¿Ya tienes cuenta? Inicia sesión' : '¿No tienes cuenta? Crear cuenta'}
            </button>
          </div>

        </div>

        {/* Security badge footer */}
        <div className="flex items-center justify-center gap-2 mt-6 text-caption text-fg-secondary">
          <Shield className="h-3.5 w-3.5 text-fg-success" />
          <span>Autenticación firmada con HMAC-SHA256 y cifrado AES-256-GCM</span>
        </div>
      </div>
    </div>
  );
};
