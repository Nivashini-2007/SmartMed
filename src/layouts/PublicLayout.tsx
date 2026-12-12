import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getDashboardPathForRole } from '../components/ProtectedRoute';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <Link
            to="/"
            className="font-display text-xl font-bold tracking-tight text-blue-800 whitespace-nowrap shrink-0"
          >
            SmartMed
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <Link to="/features" className="hover:text-blue-700 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Features
            </Link>
            <Link to="/about" className="hover:text-blue-700 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              About
            </Link>
            <a href="/api/docs" target="_blank" rel="noreferrer" className="hover:text-blue-700 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              API Docs
            </a>
            {!isAuthenticated && (
              <Link to="/login" className="hover:text-blue-700 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
                Sign In
              </Link>
            )}
          </nav>

          <div className="flex items-center shrink-0">
            {isAuthenticated && user ? (
              <Link
                to={getDashboardPathForRole(user.role)}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </Link>
            ) : (
              <Link
                to="/register"
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                Get Started
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-slate-900">SmartMed</p>
            <p className="text-xs text-slate-500 max-w-2xl">
              SmartMed is a medication adherence management platform, not a medical diagnosis or treatment tool. Always follow your healthcare professional&apos;s prescription and never adjust dosages without clinical guidance.
            </p>
          </div>
          <div className="flex items-center gap-6 text-xs font-medium text-slate-600 shrink-0">
            <Link to="/features" className="hover:text-slate-900 whitespace-nowrap">Features</Link>
            <Link to="/about" className="hover:text-slate-900 whitespace-nowrap">About</Link>
            <Link to="/login" className="hover:text-slate-900 whitespace-nowrap">Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
