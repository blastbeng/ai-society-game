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
  featureVector,
  forward,
  labelBatch,
  newPolicy,
  normalizePolicy,
  policyHash,
  pruneCuration,
  sample,
  sampleId,
  train,
  type BatchCuration,
  type BatchLabelOptions,
  type BatchPick,
  type PolicyAction,
  type PolicyFeature,
  type PolicyRecord,
  type PolicySample,
  type PolicyStep,
  type TrainingExample,
} from './net';
