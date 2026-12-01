import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import ForgotPassword from '@/app/forgot-password';
import Onboarding from '@/app/onboarding';
import SignIn from '@/app/sign-in';
import SignUp from '@/app/sign-up';

const mockReplace = jest.fn();
jest.mock('expo-router', () => {
  const { cloneElement } = jest.requireActual('react');
  return {
    router: { replace: (...a: unknown[]) => mockReplace(...a) },
    Link: ({ children, href }: { children: ReactElement; href: string }) =>
      cloneElement(children, { onPress: () => mockReplace(`link:${href}`) }),
    Redirect: () => null,
    useLocalSearchParams: () => ({}),
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, SafeAreaProvider: View };
});
jest.mock('expo-linking', () => ({ createURL: (p: string) => `https://app.example.com${p}` }));

const mockAuth = {
  signInWithPassword: jest.fn(),
  signUp: jest.fn(),
  resend: jest.fn(),
  resetPasswordForEmail: jest.fn(),
};
const mockRpc = jest.fn();
const mockRefresh = jest.fn();
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({
    client: { auth: mockAuth, rpc: mockRpc },
    refreshBusinesses: mockRefresh,
    signOut: jest.fn(),
  }),
}));

beforeEach(() => jest.clearAllMocks());

describe('Sign in', () => {
  test('validates before calling Supabase', async () => {
    await render(<SignIn />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter your email address.')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password.')).toBeOnTheScreen();
    expect(mockAuth.signInWithPassword).not.toHaveBeenCalled();
  });

  test('signs in and routes on', async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: null });
    await render(<SignIn />);
    await fireEvent.changeText(screen.getByLabelText('Email'), ' edel@example.com ');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'glowing1');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({ email: 'edel@example.com', password: 'glowing1' });
  });

  test('shows a plain-language error for wrong details', async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials', message: 'Invalid login credentials' } });
    await render(<SignIn />);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'edel@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'wrong');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/do not match/)).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('Sign up', () => {
  test('creates the account and asks the user to confirm their email', async () => {
    mockAuth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    mockAuth.resend.mockResolvedValue({ error: null });
    await render(<SignUp />);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'edel@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'glowing1');
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), 'glowing1');
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Check your email')).toBeOnTheScreen();
    expect(mockAuth.signUp).toHaveBeenCalledWith({
      email: 'edel@example.com',
      password: 'glowing1',
      options: { emailRedirectTo: 'https://app.example.com/auth/callback' },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Resend email' }));
    expect(await screen.findByText('Sent again')).toBeOnTheScreen();
    expect(mockAuth.resend).toHaveBeenCalledWith(expect.objectContaining({ type: 'signup', email: 'edel@example.com' }));
  });

  test('blocks mismatched passwords', async () => {
    await render(<SignUp />);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'edel@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'glowing1');
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), 'glowing2');
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('The passwords do not match.')).toBeOnTheScreen();
    expect(mockAuth.signUp).not.toHaveBeenCalled();
  });
});

test('Forgot password sends a reset link back to the app', async () => {
  mockAuth.resetPasswordForEmail.mockResolvedValue({ error: null });
  await render(<ForgotPassword />);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'edel@example.com');
  await fireEvent.press(screen.getByRole('button', { name: 'Send reset link' }));
  expect(await screen.findByText('Check your email')).toBeOnTheScreen();
  expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledWith('edel@example.com', {
    redirectTo: 'https://app.example.com/reset-password',
  });
});

describe('Onboarding', () => {
  async function fillAll() {
    await render(<Onboarding />);
    const cont = () => fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    // Step 1
    await cont();
    expect(screen.getByText('Enter your business name.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Business name'), 'Glow Studio');
    await fireEvent.changeText(screen.getByLabelText('Country'), 'united k');
    await fireEvent.press(screen.getByRole('radio', { name: 'United Kingdom' }));
    expect(screen.getByLabelText('Currency for your prices').props.value).toBe('GBP');
    await cont();
    // Step 2
    expect(screen.getByText('Business type')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: /^Salon/ }));
    await fireEvent.press(screen.getByRole('radio', { name: 'No' }));
    await cont();
    // Step 3
    await fireEvent.press(screen.getByRole('radio', { name: /^I work with a team/ }));
    await cont();
    // Step 4
    await fireEvent.changeText(screen.getByLabelText('Service name'), 'Brow lamination');
    await fireEvent.changeText(screen.getByLabelText('Price (GBP)'), '65');
    await fireEvent.changeText(screen.getByLabelText('Online booking link (optional)'), 'glow.example.com');
    await cont();
    // Step 5
    await fireEvent.changeText(screen.getByLabelText('Word 1'), 'Warm');
    await fireEvent.changeText(screen.getByLabelText('Word 2'), 'Polished');
    await fireEvent.changeText(screen.getByLabelText('Word 3'), 'Honest');
  }

  test('walks all five steps and saves the profile in one call', async () => {
    mockRpc.mockResolvedValue({ data: 'biz-1', error: null });
    await fillAll();
    await fireEvent.press(screen.getByRole('button', { name: 'Finish setup' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
    expect(mockRpc).toHaveBeenCalledWith('complete_onboarding', {
      p_name: 'Glow Studio',
      p_country: 'GB',
      p_currency: 'GBP',
      p_business_type: 'salon',
      p_workspace_mode: 'team',
      p_services: [{ name: 'Brow lamination', price: 65 }],
      p_booking_link: 'https://glow.example.com/',
      p_brand_voice: ['warm', 'polished', 'honest'],
      p_sample_post: null,
    });
    expect(mockRefresh).toHaveBeenCalled();
  });

  test('keeps the answers and explains when saving fails', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'network' } });
    await fillAll();
    await fireEvent.press(screen.getByRole('button', { name: 'Finish setup' }));
    expect(await screen.findByText(/Nothing you entered has been lost/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Word 1').props.value).toBe('Warm');
    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('Back returns to the previous step', async () => {
    await render(<Onboarding />);
    await fireEvent.changeText(screen.getByLabelText('Business name'), 'Glow');
    await fireEvent.press(screen.getByRole('radio', { name: 'Australia' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText('Business name').props.value).toBe('Glow');
  });
});
