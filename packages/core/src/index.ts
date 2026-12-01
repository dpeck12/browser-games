export { Game, type GameOptions } from "./game";
export { Scene, SceneManager, type AutoplayStep, type TapTarget } from "./scene";
export { PlaceholderScene, type PlaceholderInfo } from "./placeholder";
export { Input } from "./input";
export { FixedStep } from "./loop";
export { Rng, hashSeed } from "./rng";
export { SafeStorage, type SaveBackend } from "./storage";
export { fitScale, expandFit, DESIGN_WIDTH, DESIGN_HEIGHT, type Fit, type ViewFit } from "./scale";
export { MuteButton } from "./mute-button";
export { PlaytestLog, attachPlaytest, playtestEnabled, playtestEvent, type GameplaySource, type PlaytestEvent, type PlaytestRun, type PlaytestSummary } from "./playtest";
export { EndPanel, goalFraction, itchLinks, openLink, ITCH_OWNER, type EndGoal, type EndLink } from "./end-panel";
export { TeachOverlay, TeachProgress, handPose, TEACH_LOOP, type TeachStep, type TeachOptions, type HandPose } from "./teach";
export {
  Button,
  bodyFamily,
  bodyStyle,
  darken,
  displayFamily,
  displayStyle,
  drawPanel,
  fitFontSize,
  loadThemeFonts,
  objectRadius,
  themeCase,
  mix,
  lightColour,
  withAlpha,
  materialOf,
  outlineColour,
  shadowInk,
  snapTo,
  type ButtonKind,
  type GameTheme,
} from "./theme";
export { BUTTON_LABEL, type BgApi, type BgInteractive, type BgText, type BgRect } from "./test-hook-types";
export { GameAudio, SOUNDS, varyPitch, type SoundName, type SoundSpec } from "./audio";
export * from "./music";
export { MusicBed } from "./music-bed";
export {
  Analytics,
  consoleSink,
  beaconSink,
  type AnalyticsSink,
  type GameEvent,
  type LevelStats,
  type Summary,
} from "./analytics";
export { ease, Tween, Tweens, Shake, HitStop, Particles, type Easing, type BurstOptions } from "./juice";
export { median, rampReport, describeRamp, type RampOptions, type RampReport } from "./ramp";
export { MOODS, SPACE, FIELD, SAFE, MATERIAL_BURSTS, moodOf, depthOf, depthShapeCost, motionOf, rectsOverlap, titleLayout, playLayout, endLayout, type Mood, type DepthTokens, type MotionTokens, type EasingName, type Material, type MaterialBurst, type Rect, type TitleLayout, type PlayLayout, type EndLayout } from "./tokens";
export { verticalGradient, moodGradient, drawHighlight, drawGlow, drawRectGlow, drawShadow, drawVignette, drawLitRect, drawLitCircle, shadeOf } from "./depth";
export { snapRect, steppedDiscRows, steppedDiamondRows, steppedRingRows, polyRows, fillPixelDisc, drawPixelRing, drawPixelPoly, drawPixelRect, drawPixelDisc, drawPixelDiamond, drawPixelLine, drawPixelScenery, drawToyScenery, drawToyBlock, drawToyDisc } from "./art-draw";
export { artRng, drawArtSurface, drawHardShadowRect, drawHardShadowCircle, hardTextShadow, drawHalftone, paperOutline, drawPaperLayer, drawPaperDisc, drawGrain, drawPaperRidge, paperEdge, paperRecede, type HalftoneOptions, type PaperLayerOptions } from "./art-poster-paper";
export { Backdrop, BACKDROP_SETTINGS, backdropLayers, backdropShapeCount, type BackdropLayer, type BackdropOptions, type BackdropSetting, type Shape } from "./backdrop";
export { easeNamed, squashScale, pressTween, scorePop, enterTween, materialBurst, ScreenTransition, type TransitionKind } from "./motion";
export { drawIcon, ICON_NAMES, HUD_HEIGHT, ScorePill, Lives, ProgressBar, Toast, type IconName } from "./hud";
export { simulate, simulateOne, runAtRate, rateAudit, STANDARD_RATES, type SimAdapter, type SimOptions, type SimReport, type RunResult, type RateOptions, type RateAuditOptions, type Summary as SimSummary } from "./sim-harness";
export {
  Meta,
  dayKey,
  isDayKey,
  daysBetween,
  dailySeed,
  type AchievementDef,
  type DailyState,
  type DayKey,
  type HistoryEntry,
  type MetaOptions,
  type StreakChange,
  type StreakStatus,
} from "./meta";
export { PauseMenu, type PauseChoice, type PauseMenuOptions } from "./pause-menu";
export { PauseButton } from "./pause-button";
export { artCircle, artId, artLine, artPoly, artRect, artTexture, circlePoints, hatchRect, inkCircle, inkColour, inkLine, inkPoly, inkRect, jitter, neonCircle, neonCore, neonGrid, neonLine, neonPoly, neonRect, roundRectPoints, scanlines, seedOf, washColour, wobblePoints, type InkOptions, type NeonOptions } from "./art-ink-neon";
