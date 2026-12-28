import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, UserPlus } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { extractApiError } from '../services/api';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { KrikbuzzLogo } from '../components/ui/KrikbuzzLogo';

export function SignupPage() {
  const { signup, isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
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
    if (!name.trim() || name.trim().length < 2) {
      errors.name = 'Name must be at least 2 characters long.';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!password || password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.';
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
      await signup({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      setSuccessMessage('Account created! Redirecting to home...');
      navigate('/', { replace: true });
    } catch (err) {
      const parsed = extractApiError(err, 'Unable to create account.');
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
          <h1 className="text-2xl font-display font-bold text-white">Join the Stadium</h1>
          <p className="text-sm text-[#A8B4C5]">
            Create your fan account.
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
              label="Full name"
              type="text"
              name="name"
              autoComplete="name"
              placeholder="Virat Fan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={fieldErrors.name}
              required
            />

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
              autoComplete="new-password"
              placeholder="At least 8 characters"
              hint="Minimum 8 characters."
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
              leftIcon={UserPlus}
              className="w-full mt-2"
            >
              Create account
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-[#A8B4C5]">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#C7F36B] hover:underline">
              Log in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
