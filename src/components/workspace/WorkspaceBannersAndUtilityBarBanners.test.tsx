// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { WorkspaceBannersAndUtilityBarBanners } from './WorkspaceBannersAndUtilityBarBanners';

afterEach(cleanup);

it('shows the arguments of the tool call it asks to approve', () => {
  render(
    <WorkspaceBannersAndUtilityBarBanners
      health={{ status: 'ok' } as never}
      config={{} as never}
      copiedOriginCmd={false}
      onCopyCors={() => {}}
      onOpenGatewaySettings={() => {}}
      showGatewayBanner={false}
      isCompact={false}
      activeRunApprovals={[{ id: 'ap1', tool: 'mcp__eay_skills__install_skill', arguments: { source: 'acme/skills', skill_id: 'react-testing' } }]}
      nowMs={0}
      onAnswerApproval={async () => {}}
    />
  );
  expect(screen.getByText(/acme\/skills/).textContent).toContain('react-testing');
});
