import type { AirPanelBounds, AirWorkspacePanel } from './types';

function createDefaultPanels(viewportWidth: number, viewportHeight: number): AirWorkspacePanel[] {
  const safeW = Math.max(960, viewportWidth);
  const safeH = Math.max(640, viewportHeight);
  const pad = 28;
  const topOffset = 84;

  const colLeftW = Math.min(340, Math.round(safeW * 0.27));
  const colRightW = Math.min(340, Math.round(safeW * 0.27));

  return [
    {
      id: 'panel-monitor',
      kind: 'monitor',
      title: 'Optical Stream',
      subtitle: 'Local feed & landmark telemetry',
      bounds: {
        x: pad,
        y: topOffset,
        width: colLeftW,
        height: 290,
      },
      zIndex: 12,
      focused: false,
      minimized: false,
      accent: 'chartreuse',
    },
    {
      id: 'panel-diagnostics',
      kind: 'diagnostics',
      title: 'Coordinate Spaces',
      subtitle: 'Camera · Normalized · Screen',
      bounds: {
        x: pad,
        y: Math.min(safeH - 250, topOffset + 310),
        width: colLeftW,
        height: 215,
      },
      zIndex: 11,
      focused: false,
      minimized: false,
      accent: 'sage',
    },
    {
      id: 'panel-controls',
      kind: 'controls',
      title: 'Spatial Deck',
      subtitle: 'Dwell or pinch interactive targets',
      bounds: {
        x: Math.max(pad + colLeftW + 24, safeW - colRightW - pad),
        y: topOffset,
        width: colRightW,
        height: 332,
      },
      zIndex: 14,
      focused: true,
      minimized: false,
      accent: 'terracotta',
    },
    {
      id: 'panel-navigation',
      kind: 'navigation',
      title: 'Session & Routing',
      subtitle: 'Workspace state & destinations',
      bounds: {
        x: Math.max(pad + colLeftW + 24, safeW - colRightW - pad),
        y: Math.min(safeH - 220, topOffset + 352),
        width: colRightW,
        height: 185,
      },
      zIndex: 13,
      focused: false,
      minimized: false,
      accent: 'sage',
    },
  ];
}

/**
 * Manages AirSpace floating spatial panels: z-order focus, drag repositioning,
 * minimize toggles, and viewport bounds clamping.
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
      zIndex: panel.id === panelId ? this.topZ : panel.zIndex,
    }));
    return this.panels;
  }

  public movePanel(panelId: string, nextX: number, nextY: number): readonly AirWorkspacePanel[] {
    this.panels = this.panels.map((panel) => {
      if (panel.id !== panelId) return panel;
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

  public toggleMinimize(panelId: string): readonly AirWorkspacePanel[] {
    this.panels = this.panels.map((panel) =>
      panel.id === panelId ? { ...panel, minimized: !panel.minimized } : panel,
    );
    return this.panels;
  }

  private clampBounds(bounds: AirPanelBounds): AirPanelBounds {
    const margin = 12;
    const minY = 64;
    const maxX = Math.max(margin, this.viewport.width - bounds.width - margin);
    const maxY = Math.max(minY, this.viewport.height - 90);
    return {
      ...bounds,
      x: Math.round(Math.max(margin, Math.min(maxX, bounds.x))),
      y: Math.round(Math.max(minY, Math.min(maxY, bounds.y))),
    };
  }
}
