import { navigateWithReload } from '@/core/utils/navigation';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { signIn } from 'next-auth/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { LoginScene } from '.';

vi.mock('@/core/components/LoginLocalOidcSwitch', () => ({
  LoginLocalOidcSwitch: () => <input aria-label="Password" type="password" />,
}));
vi.mock('@/core/utils/navigation', () => ({ navigateWithReload: vi.fn() }));

afterEach(() => vi.clearAllMocks());

const openTokenForm = async () => {
  const user = userEvent.setup();
  render(<LoginScene />);
  expect(screen.queryByLabelText('Recovery token')).toBeNull();
  await user.click(
    screen.getByRole('button', { name: 'Use a recovery token' }),
  );
  return user;
};

describe('the recovery token on the login page', () => {
  test('sits behind a link, never beside the password field', async () => {
    const user = await openTokenForm();

    expect(screen.getByLabelText('Recovery token')).toBeInTheDocument();
    expect(screen.queryByLabelText('Password')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(screen.queryByLabelText('Recovery token')).toBeNull();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });

  test('signs in with it and goes to the recovery screen', async () => {
    vi.mocked(signIn).mockResolvedValue({
      error: null,
      ok: true,
      status: 200,
      url: null,
    });
    const user = await openTokenForm();

    await user.type(screen.getByLabelText('Recovery token'), ' dfe_rt_fake ');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() =>
      expect(navigateWithReload).toHaveBeenCalledWith('/recovery'),
    );
    expect(signIn).toHaveBeenCalledWith('recovery-token', {
      redirect: false,
      token: 'dfe_rt_fake',
    });
  });

  test("shows the engine's refusal and stays", async () => {
    vi.mocked(signIn).mockResolvedValue({
      error: 'That is not an unused recovery token',
      ok: false,
      status: 401,
      url: null,
    });
    const user = await openTokenForm();

    await user.type(screen.getByLabelText('Recovery token'), 'dfe_rt_used');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(
      await screen.findByText('That is not an unused recovery token'),
    ).toBeInTheDocument();
    expect(navigateWithReload).not.toHaveBeenCalled();
  });

  test('asks for one token when several are pasted', async () => {
    const user = await openTokenForm();

    await user.type(
      screen.getByLabelText('Recovery token'),
      'dfe_rt_firstdfe_rt_second',
    );
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Paste one token only')).toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });

  test('puts focus back on the link that opened it', async () => {
    const user = await openTokenForm();

    await user.click(screen.getByRole('button', { name: 'Back to sign in' }));

    expect(
      screen.getByRole('button', { name: 'Use a recovery token' }),
    ).toHaveFocus();
  });
});
