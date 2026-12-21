/**
 * `@ais/policy` — the individual policy network (S5).
 *
 * A mind's policy is a small feed-forward network that orders one of the body's
 * own primitive actions from the body's situation, and that is changed by what
 * that action actually gave. The package holds the mechanism only: the shape of
 * a policy, its forward pass, one policy-gradient step with a rollback, and the
 * digest a snapshot and the state hash are built from. The world supplies the
 * features, the gain and the cadence; nothing here knows a body, a place or a
 * culture.
 */
export {
  POLICY_ACTIONS,
  POLICY_FEATURES,
  POLICY_SHAPE,
  argmax,
  batchCoverage,
  batchOf,
  effectiveWeights,
  featureVector,
  forward,
  labelBatch,
  newPolicy,
  newPolicyDelta,
  normalizeDelta,
  normalizePolicy,
  policyHash,
  pruneCuration,
  PROBE_ID_SUFFIX,
  sample,
  sampleId,
  isProbeId,
  totalVariation,
  train,
  trainDelta,
  type BatchCuration,
  type BatchLabelOptions,
  type BatchPick,
  type PolicyAction,
  type PolicyDelta,
  type PolicyFeature,
  type PolicyRecord,
  type PolicySample,
  type PolicyStep,
  type PolicyWeights,
  type StepRejectReason,
  type TrainingExample,
} from './net';
