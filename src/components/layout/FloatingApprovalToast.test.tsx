// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { FloatingApprovalToast } from './FloatingApprovalToast';

afterEach(cleanup);

it('shows the arguments of the tool call it asks to approve', () => {
  render(
    <FloatingApprovalToast
      visible
      approvals={[{ id: 'ap1', tool: 'mcp__eay_skills__install_skill', arguments: { source: 'acme/skills', skill_id: 'react-testing' } }]}
      nowMs={0}
      approvalSoundOn={false}
      onToggleSound={() => {}}
      onInspect={() => {}}
      onAnswer={() => {}}
    />
  );
  expect(screen.getByText(/acme\/skills/).textContent).toContain('react-testing');
});
