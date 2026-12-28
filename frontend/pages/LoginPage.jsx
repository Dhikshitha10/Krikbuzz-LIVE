import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { extractApiError } from '../services/api';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { KrikbuzzLogo } from '../components/ui/KrikbuzzLogo';

export function LoginPage() {
  const { login, isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={isAdmin ? '/admin' : '/'} replace />;
  }

  const validate = () => {
    const errors = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Password is required.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSuccessMessage('');

    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const loggedInUser = await login({ email: email.trim(), password });
      setSuccessMessage('Login successful. Redirecting...');
      const fromPath = location.state?.from?.pathname;
      const targetPath =
        loggedInUser.role === 'admin'
          ? '/admin'
          : fromPath && fromPath !== '/login' && fromPath !== '/signup'
            ? fromPath
            : '/';
      navigate(targetPath, { replace: true });
    } catch (err) {
      const parsed = extractApiError(err, 'Invalid email or password.');
      setFormError(parsed.message);
      if (parsed.details) {
        setFieldErrors(parsed.details);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <KrikbuzzLogo size="lg" centered showTagline />
          <h1 className="text-2xl font-display font-bold text-white">Welcome back</h1>
          <p className="text-sm text-[#A8B4C5]">
            Sign in to access your match centre.
          </p>
        </div>

        <Card className="p-6 sm:p-7">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-xl bg-[#FF5364]/10 border border-[#FF5364]/40 px-4 py-3 text-sm text-[#FF5364]"
              >
                {formError}
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="rounded-xl bg-[#39C6B5]/10 border border-[#39C6B5]/40 px-4 py-3 text-sm text-[#39C6B5]"
              >
                {successMessage}
              </div>
            )}

            <Input
              label="Email address"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="fan@krikbuzz.live"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
              required
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
              required
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="p-1 text-[#A8B4C5] hover:text-white transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              }
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isSubmitting}
              leftIcon={LogIn}
              className="w-full mt-2"
            >
              Log in
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-[#A8B4C5]">
            New to KRIKBUZZ LIVE?{' '}
            <Link to="/signup" className="font-semibold text-[#C7F36B] hover:underline">
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
