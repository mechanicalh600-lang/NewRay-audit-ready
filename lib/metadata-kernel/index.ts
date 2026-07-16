export {
  MetadataKernel,
  MetadataRegistry,
  DependencyGraph,
  CompatibilityMatrix,
  BaseSchemaValidator,
  MigrationTracker,
} from './MetadataKernel';
export type {
  MetadataDefinition,
  MetadataComponent,
  LifecycleStage,
  SemVer,
  DependencyRef,
  CompatibilityResult,
  CompatibilityConflict,
  SchemaValidator,
  MigrationRecord,
  PublishOptions,
  PublishResult,
  DiscoveryQuery,
  MetadataDefinitionWithTags,
  MetadataDefinitionWithMetadata,
} from './MetadataKernel';
export { parseSemVer, semVerToString, compareSemVer, satisfies } from './MetadataKernel';
