// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { COPILOT_NAME, EyaCharacter, EyaMood } from './EyaCharacter';

afterEach(cleanup);

describe('EyaCharacter', () => {
  it.each<EyaMood>([
    'idle',
    'sleeping',
    'listening',
    'thinking',
    'approval',
    'happy',
    'error',
    'offline',
  ])('reflects the %s mood on the cozy 3D SVG avatar', (mood) => {
    const { container } = render(<EyaCharacter mood={mood} size="md" />);
    const avatar = container.querySelector('[data-eya-mood]');
    expect(avatar).toBeTruthy();
    expect(avatar?.getAttribute('data-eya-mood')).toBe(mood);
    expect(avatar?.getAttribute('data-eya-style')).toBe('cozy-3d');
  });

  it('reacts interactively to clicks with happy mood, project-aware speech bubble, and tap streak escalation', () => {
    const { container } = render(
      <EyaCharacter
        mood="idle"
        size="lg"
        interactive
        showSpeechBubble
        projectName="EAY Core"
      />
    );

    const button = screen.getByRole('button', {
      name: new RegExp(`${COPILOT_NAME}.*click to interact`, 'i'),
    });
    expect(button).toBeTruthy();

    fireEvent.click(button);
    const avatar = container.querySelector('[data-eya-mood]');
    expect(avatar?.getAttribute('data-eya-mood')).toBe('happy');
    expect(screen.getByRole('status').textContent).toContain('EAY Core');

    // Tap 3 more times to trigger the 4th-tap playful streak message
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    expect(screen.getByRole('status').textContent).toContain('fully charged');
  });

  it('shows contextual status quips for non-idle states like offline and approval', () => {
    const { rerender } = render(
      <EyaCharacter mood="offline" size="lg" interactive showSpeechBubble />
    );

    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('status').textContent).toMatch(/gateway/i);

    rerender(<EyaCharacter mood="approval" size="lg" interactive showSpeechBubble />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('status').textContent).toMatch(/green light/i);
  });

  it('renders interactive ASCII kaomoji faces in Fully ASCII mode', () => {
    const { container, rerender } = render(
      <EyaCharacter mood="idle" size="lg" isAscii interactive showSpeechBubble />
    );

    const asciiNode = container.querySelector('[data-eya-ascii="true"]');
    expect(asciiNode).toBeTruthy();
    expect(asciiNode?.textContent).toBe('[^‿^]');

    fireEvent.click(screen.getByRole('button'));
    expect(container.querySelector('[data-eya-ascii="true"]')?.textContent).toBe('[^◡^]');
    expect(screen.getByRole('status').textContent).toContain('>');

    rerender(<EyaCharacter mood="error" size="md" isAscii />);
    expect(container.querySelector('[data-eya-ascii="true"]')?.textContent).toBe('[>_<]');

    rerender(<EyaCharacter mood="offline" size="md" isAscii />);
    expect(container.querySelector('[data-eya-ascii="true"]')?.textContent).toBe('[-_-]');
  });

  it('renders context-sensitive 3D gesture accessories (lightbulb for idea, sunglasses for cool) and ASCII badges', () => {
    const { container, rerender } = render(
      <EyaCharacter mood="idle" size="lg" gesture="idea" gestureNonce={1} />
    );

    expect(container.querySelector('[data-eya-gesture="idea"]')).toBeTruthy();
    expect(container.querySelector('[data-eya-gesture-accessory="idea"]')).toBeTruthy();
    expect(container.querySelector('.eya-gesture-pop')).toBeTruthy();

    rerender(<EyaCharacter mood="happy" size="md" gesture="cool" gestureNonce={2} />);
    expect(container.querySelector('[data-eya-gesture="cool"]')).toBeTruthy();
    expect(container.querySelector('[data-eya-gesture-accessory="cool"]')).toBeTruthy();
    expect(container.querySelector('.eya-gesture-drop')).toBeTruthy();

    rerender(<EyaCharacter mood="happy" size="md" gesture="cool" isAscii />);
    expect(container.querySelector('[data-eya-ascii="true"]')?.textContent).toBe('[B-)]');

    rerender(<EyaCharacter mood="idle" size="md" gesture="idea" isAscii />);
    expect(container.querySelector('[data-eya-ascii="true"]')?.textContent).toContain('(!)');
  });
});
