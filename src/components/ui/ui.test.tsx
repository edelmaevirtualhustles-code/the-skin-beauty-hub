import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Button } from './Button';
import { ChoiceList } from './ChoiceList';
import { Notice } from './Notice';
import { TextField } from './TextField';

describe('Button', () => {
  test('calls onPress and exposes an accessible name', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('ignores presses while loading and announces busy', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" onPress={onPress} loading />);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeBusy();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  test('ignores presses when disabled', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" onPress={onPress} disabled />);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('TextField', () => {
  test('shows its error and toggles password visibility', async () => {
    await render(<TextField label="Password" value="x" secureTextEntry revealable error="Enter your password." />);
    expect(screen.getByText('Enter your password.')).toBeOnTheScreen();
    const input = screen.getByLabelText('Password');
    expect(input.props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false);
  });
});

describe('ChoiceList', () => {
  function Harness() {
    const [v, setV] = useState<'a' | 'b' | null>(null);
    return (
      <ChoiceList
        label="Pick"
        value={v}
        onChange={setV}
        options={[
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ]}
      />
    );
  }

  test('works as a radio group', async () => {
    await render(<Harness />);
    const beta = screen.getByRole('radio', { name: 'Beta' });
    expect(beta).not.toBeChecked();
    await fireEvent.press(beta);
    expect(screen.getByRole('radio', { name: 'Beta' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Alpha' })).not.toBeChecked();
  });
});

test('Notice pairs colour with a title and message', async () => {
  await render(<Notice tone="error" message="Try again." />);
  expect(screen.getByText('Something went wrong')).toBeOnTheScreen();
  expect(screen.getByText('Try again.')).toBeOnTheScreen();
});
