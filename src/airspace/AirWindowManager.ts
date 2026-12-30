import type { AirPanelBounds, AirWorkspacePanel } from './types';

const MIN_PANEL_WIDTH = 260;
const MIN_PANEL_HEIGHT = 120;
const MAX_PANEL_WIDTH = 560;
const MAX_PANEL_HEIGHT = 640;

function createDefaultPanels(viewportWidth: number, viewportHeight: number): AirWorkspacePanel[] {
  const safeW = Math.max(960, viewportWidth);
  const safeH = Math.max(640, viewportHeight);
  const pad = 24;
  const topOffset = 68;

  const colLeftW = Math.min(340, Math.round(safeW * 0.27));
  const colRightW = Math.min(356, Math.round(safeW * 0.28));

  return [
    {
      id: 'panel-monitor',
      kind: 'monitor',
      title: 'Optical Telemetry',
      subtitle: 'Camera & landmark pipeline',
      bounds: {
        x: pad,
        y: topOffset,
        width: colLeftW,
        height: 290,
      },
      zIndex: 12,
      focused: false,
      minimized: false,
      visible: true,
      selected: false,
      locked: false,
      accent: 'chartreuse',
    },
    {
      id: 'panel-diagnostics',
      kind: 'diagnostics',
      title: 'Spatial Diagnostics',
      subtitle: 'Latency · Confidence · Safety',
      bounds: {
        x: pad,
        y: Math.min(safeH - 290, topOffset + 312),
        width: colLeftW,
        height: 220,
      },
      zIndex: 11,
      focused: false,
      minimized: true,
      visible: true,
      selected: false,
      locked: false,
      accent: 'sage',
    },
    {
      id: 'panel-controls',
      kind: 'controls',
      title: 'Active Workspace',
      subtitle: 'Contextual section controls',
      bounds: {
        x: Math.max(pad + colLeftW + 24, safeW - colRightW - pad),
        y: topOffset,
        width: colRightW,
        height: Math.min(500, safeH - 168),
      },
      zIndex: 14,
      focused: true,
      minimized: false,
      visible: true,
      selected: true,
      locked: false,
      accent: 'terracotta',
    },
    {
      id: 'panel-navigation',
      kind: 'navigation',
      title: 'Session & Workspace',
      subtitle: 'Routing & layout presets',
      bounds: {
        x: Math.max(pad + colLeftW + 24, safeW - colRightW - pad),
        y: Math.min(safeH - 200, topOffset + 340),
        width: colRightW,
        height: 185,
      },
      zIndex: 13,
      focused: false,
      minimized: true,
      visible: false,
      selected: false,
      locked: false,
      accent: 'sage',
    },
  ];
}

/**
 * Manages reusable floating spatial panels:
 * position, width, height, visibility, minimized state, active focus,
 * z-order layering, selection, and interaction locking.
 */
export class AirWindowManager {
  private panels: AirWorkspacePanel[];
  private topZ = 15;
  private viewport = { width: 1280, height: 760 };

  constructor(viewportWidth = 1280, viewportHeight = 760) {
    this.viewport = { width: viewportWidth, height: viewportHeight };
    this.panels = createDefaultPanels(viewportWidth, viewportHeight);
  }

  public getPanels(): readonly AirWorkspacePanel[] {
    return this.panels;
  }

  public getPanel(panelId: string): AirWorkspacePanel | undefined {
    return this.panels.find((p) => p.id === panelId);
  }

  public getFocusedPanel(): AirWorkspacePanel | undefined {
    return this.panels.find((p) => p.focused && p.visible) ?? this.panels.find((p) => p.visible);
  }

  public setViewportSize(width: number, height: number): void {
    this.viewport = {
      width: Math.max(360, width),
      height: Math.max(480, height),
    };
    this.panels = this.panels.map((panel) => ({
      ...panel,
      bounds: this.clampBounds(panel.bounds),
    }));
  }

  public resetLayout(): readonly AirWorkspacePanel[] {
    this.topZ = 15;
    this.panels = createDefaultPanels(this.viewport.width, this.viewport.height);
    return this.panels;
  }

  public focusPanel(panelId: string): readonly AirWorkspacePanel[] {
    this.topZ += 1;
    this.panels = this.panels.map((panel) => ({
      ...panel,
      focused: panel.id === panelId,
      selected: panel.id === panelId,
      zIndex: panel.id === panelId ? this.topZ : panel.zIndex,
    }));
    return this.panels;
  }

  public selectPanel(panelId: string): readonly AirWorkspacePanel[] {
    this.panels = this.panels.map((panel) => ({
      ...panel,
      selected: panel.id === panelId,
    }));
    return this.panels;
  }

  public movePanel(panelId: string, nextX: number, nextY: number): readonly AirWorkspacePanel[] {
    this.panels = this.panels.map((panel) => {
      if (panel.id !== panelId || panel.locked) return panel;
      return {
        ...panel,
        bounds: this.clampBounds({
          ...panel.bounds,
          x: nextX,
          y: nextY,
        }),
      };
    });
    return this.panels;
  }

  public resizePanel(
    panelId: string,
    nextWidth: number,
    nextHeight: number,
  ): readonly AirWorkspacePanel[] {
    this.panels = this.panels.map((panel) => {
      if (panel.id !== panelId || panel.locked) return panel;
      return {
        ...panel,
        bounds: this.clampBounds({
          ...panel.bounds,
          width: Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, nextWidth)),
          height: Math.max(MIN_PANEL_HEIGHT, Math.min(MAX_PANEL_HEIGHT, nextHeight)),
        }),
      };
    });
    return this.panels;
  }

  public scaleFocusedPanel(deltaWidth: number, deltaHeight: number): readonly AirWorkspacePanel[] {
    const target = this.getFocusedPanel();
    if (!target || target.locked) return this.panels;
    return this.resizePanel(
      target.id,
      target.bounds.width + deltaWidth,
      target.bounds.height + deltaHeight,
    );
  }

  public toggleMinimize(panelId: string): readonly AirWorkspacePanel[] {
    this.panels = this.panels.map((panel) =>
      panel.id === panelId ? { ...panel, minimized: !panel.minimized } : panel,
    );
    return this.panels;
  }

  public setPanelVisible(panelId: string, visible: boolean): readonly AirWorkspacePanel[] {
    this.panels = this.panels.map((panel) =>
      panel.id === panelId ? { ...panel, visible } : panel,
    );
    if (visible) {
      return this.focusPanel(panelId);
    }
    return this.panels;
  }

  public toggleLockPanel(panelId: string): readonly AirWorkspacePanel[] {
    this.panels = this.panels.map((panel) =>
      panel.id === panelId ? { ...panel, locked: !panel.locked } : panel,
    );
    return this.panels;
  }

  public restoreAllPanels(): readonly AirWorkspacePanel[] {
    this.panels = this.panels.map((panel) => ({
      ...panel,
      visible: true,
      minimized: false,
    }));
    return this.panels;
  }

  private clampBounds(bounds: AirPanelBounds): AirPanelBounds {
    const margin = 12;
    const minY = 56;
    const width = Math.min(bounds.width, Math.max(MIN_PANEL_WIDTH, this.viewport.width - margin * 2));
    const height = Math.min(
      bounds.height,
      Math.max(MIN_PANEL_HEIGHT, this.viewport.height - minY - 76),
    );
    const maxX = Math.max(margin, this.viewport.width - width - margin);
    const maxY = Math.max(minY, this.viewport.height - 110);
    return {
      x: Math.round(Math.max(margin, Math.min(maxX, bounds.x))),
      y: Math.round(Math.max(minY, Math.min(maxY, bounds.y))),
      width: Math.round(width),
      height: Math.round(height),
    };
  }
}
