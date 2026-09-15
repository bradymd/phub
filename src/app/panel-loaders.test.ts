import { describe, expect, it } from 'vitest';
import { panels } from '../config/panels';
import { panelLoaders, systemPanelIds } from './panel-loaders';

describe('panel loaders', () => {
  it('has a runtime loader for every dashboard panel and system panel', () => {
    const dashboardPanelIds = panels.map(panel => panel.id);
    const expectedIds = [...dashboardPanelIds, ...systemPanelIds].sort();
    const actualIds = Object.keys(panelLoaders).sort();

    expect(actualIds).toEqual(expectedIds);
  });
});
