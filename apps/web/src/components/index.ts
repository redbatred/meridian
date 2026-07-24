/**
 * The Meridian design system.
 *
 * Every screen composes from this barrel and nothing else. If a screen needs a
 * new visual treatment, it belongs here first so the next screen can reuse it.
 */

export { Button, type ButtonProps, type ButtonSize, type ButtonVariant } from "./Button/Button";
export { Dialog, type DialogProps } from "./Dialog/Dialog";
export { Field, LabelledTextInput, TextInput, type TextInputProps } from "./Field/Field";
export { Graticule } from "./Graticule/Graticule";
export { Icon, type IconName, type IconProps } from "./Icon/Icon";
export { Meter, type MeterProps, type MeterTone } from "./Meter/Meter";
export { Divider, Panel, PanelHeader, type PanelProps } from "./Panel/Panel";
export { PlayerMark, type PlayerMarkProps } from "./PlayerMark/PlayerMark";
export { ScoreCounter, type ScoreCounterProps } from "./ScoreCounter/ScoreCounter";
export {
  SegmentedControl,
  type SegmentedControlProps,
  type SegmentedOption,
} from "./SegmentedControl/SegmentedControl";
export { Stat, StatGroup, type StatProps } from "./Stat/Stat";
export { Switch, type SwitchProps } from "./Switch/Switch";
export {
  Accent,
  Data,
  Display,
  Label,
  Prose,
  type DataSize,
  type DataTone,
  type DisplaySize,
} from "./Text/Text";
export { ToastViewport } from "./Toast/ToastViewport";
export { toast, useToastStore, type ToastTone } from "./Toast/toastStore";
