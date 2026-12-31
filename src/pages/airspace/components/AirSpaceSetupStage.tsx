import type { AirSpaceSnapshot, AirSpaceUserPreferences } from '../../../airspace';
import { AirSetupWizard } from './AirSetupWizard';

interface AirSpaceSetupStageProps {
  readonly snapshot: AirSpaceSnapshot;
  readonly onRetryLaunch: () => void;
  readonly onStopCamera: () => void;
  readonly onCaptureTarget: () => { readonly ok: boolean; readonly reason?: string };
  readonly onRestartCalibration: () => void;
  readonly onEnterWorkspace: () => void;
  readonly onSkipCalibration: () => void;
  readonly onOpenAdvancedTutorial?: () => void;
  readonly onUpdatePreferences: (patch: Partial<AirSpaceUserPreferences>) => void;
}

/**
 * Wraps the streamlined 5-step AirSetupWizard so existing page props stay clean.
 */
export function AirSpaceSetupStage({
  onOpenAdvancedTutorial = () => {},
  ...props
}: AirSpaceSetupStageProps) {
  return <AirSetupWizard {...props} onOpenAdvancedTutorial={onOpenAdvancedTutorial} />;
}
