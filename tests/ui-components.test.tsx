import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NextRequest } from 'next/server';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { ToastProvider, useToast, Button, Input, Modal, Skeleton } from '@/components/ui';
import { middleware } from '@/middleware';

function ToastTester() {
  const { pushToast } = useToast();
  return (
    <Button onClick={() => pushToast({ title: 'Saved look', tone: 'success' })}>
      Trigger Toast
    </Button>
  );
}

describe('Design system UI primitives', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders Button, Input, Skeleton, Modal, and Toast', () => {
    const onClose = vi.fn();
    render(
      <ThemeProvider>
        <ToastProvider>
          <Input label="Atelier Name" placeholder="Meera" />
          <Skeleton data-testid="skeleton" />
          <ToastTester />
          <Modal open={true} onClose={onClose} title="Confirm Action">
            <p>Modal content</p>
          </Modal>
        </ToastProvider>
      </ThemeProvider>,
    );

    expect(screen.getByLabelText('Atelier Name')).toBeInTheDocument();
    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /trigger toast/i }));
    expect(screen.getByText('Saved look')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /close modal/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Auth middleware route protection', () => {
  it('redirects unauthenticated requests on protected routes to /login', async () => {
    const req = new NextRequest('http://localhost:3000/vault');
    const res = await middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toContain('/login');
  });

  it('allows public /login route without redirect loop', async () => {
    const req = new NextRequest('http://localhost:3000/login');
    const res = await middleware(req);
    expect(res.status).toBe(200);
  });
});
