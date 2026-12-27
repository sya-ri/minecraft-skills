import { type } from "arktype";
import { DomainId, Edition } from "./schemas.js";
import { validationTargets } from "./validationLookups.js";

const searchFields = {
  version: "string = 'latest'",
  "contains?": "string",
  limit: "number.integer >= 1 & number <= 500 = 50",
} as const;
const javaSearchFields = { ...searchFields, edition: "'java' = 'java'" } as const;

const paperTypes = type({
  "+": "reject",
  ...searchFields,
  "packageName?": "string",
});
const paperMembers = paperTypes
  .merge({
    "type?": "string",
    "kind?": "'constructor' | 'method' | 'field-or-enum-constant' | 'unknown'",
  })
  .onUndeclaredKey("reject");

export const paperMemberSearchWithFetchInput = paperMembers
  .merge({
    fetchMissing: type.boolean
      .describe(
        "a boolean that explicitly allows downloading the missing exact-version surface into the local cache (manifest size and SHA-256 verified; 30-second deadline). Does not refresh existing data.",
      )
      .default(false),
    "fetch?": "Function",
  })
  .onUndeclaredKey("reject");

const resourcepackAssets = type({
  "+": "reject",
  ...javaSearchFields,
  // The asset path API uses Array.slice limits; it does not declare the other searches' 500 cap.
  limit: "number = 50",
  "ref?": "string",
  "prefix?": "string",
  "suffix?": "string",
  "extension?": "string",
  fetch: "boolean = false",
  force: "boolean = false",
});

const versioned = {
  edition: Edition.default("java"),
  version: "string >= 1 = 'latest'",
} as const;
const scopedQuery = {
  "+": "reject",
  query: "string >= 1",
  "domain?": DomainId,
} as const;
const packQuery = {
  "+": "reject",
  ...versioned,
  query: "string >= 1",
  limit: "number.integer >= 1 & number <= 500 = 25",
} as const;

const catalogKind = type.enumerated(
  "skill",
  "reference",
  "fact-surface",
  "authoring-checklist",
  "authoring-recipe",
  "authoring-scenario",
  "authoring-guardrail",
  "authoring-diagnostic",
  "claim-policy",
  "output-requirement",
  "response-pattern",
  "intent-lookup",
  "source-tier",
  "community-dataset",
  "version-support",
);
const assetKind = type.enumerated(
  "model",
  "item-definition",
  "texture",
  "sound",
  "language",
  "blockstate",
  "atlas",
  "font",
  "any",
);

const catalog = type({
  ...scopedQuery,
  "kind?": catalogKind,
  limit: "number.integer >= 1 & number <= 200 = 10",
});

export const searchInputs = {
  authoringScenarios: type({ ...scopedQuery, limit: "number.integer >= 1 & number <= 100 = 10" }),
  catalog,
  communityDatasets: catalog.omit("kind"),
  crossSearch: type({
    ...scopedQuery,
    ...versioned,
    limit: "number.integer >= 1 & number <= 200 = 20",
  }),
  datapackEntries: type(packQuery),
  resourcepackAssetFind: type({ ...packQuery, kind: assetKind.default("any") }),
  validationLookup: type({
    "+": "reject",
    ...versioned,
    validationTarget: type.enumerated(...validationTargets),
    "domain?": DomainId,
  }),
  paperTypes,
  paperMembers,
  paperMembersWithData: paperMemberSearchWithFetchInput.omit("fetch"),
  registryEntries: type({
    "+": "reject",
    ...javaSearchFields,
    "registry?": "string",
    "exact?": "string",
    "prefix?": "string",
  }),
  commands: type({
    "+": "reject",
    ...javaSearchFields,
    "prefix?": "string",
    "parser?": "string",
  }),
  resourcepackModels: type({
    "+": "reject",
    ...javaSearchFields,
    "prefix?": "string",
    "kind?": "'model' | 'item-definition'",
  }),
  resourcepackAssets,
  minecraftAssets: resourcepackAssets
    .omit("edition", "fetch", "force")
    .merge({ version: "string" })
    .onUndeclaredKey("reject"),
};

type SearchInputJsonSchema = {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties: false;
  [key: string]: unknown;
};

function inputJsonSchema(input: Pick<typeof paperTypes, "toJsonSchema">): SearchInputJsonSchema {
  const schema = input.toJsonSchema({ target: "draft-07" });
  if (
    !("type" in schema) ||
    schema.type !== "object" ||
    !("additionalProperties" in schema) ||
    schema.additionalProperties !== false
  ) {
    throw new Error("Search input must reject undeclared fields");
  }
  return {
    ...schema,
    type: "object" as const,
    properties: schema.properties ?? {},
    additionalProperties: false as const,
  };
}

export const searchInputJsonSchemas = {
  authoringScenarios: inputJsonSchema(searchInputs.authoringScenarios),
  catalog: inputJsonSchema(searchInputs.catalog),
  communityDatasets: inputJsonSchema(searchInputs.communityDatasets),
  crossSearch: inputJsonSchema(searchInputs.crossSearch),
  datapackEntries: inputJsonSchema(searchInputs.datapackEntries),
  resourcepackAssetFind: inputJsonSchema(searchInputs.resourcepackAssetFind),
  validationLookup: inputJsonSchema(searchInputs.validationLookup),
  paperTypes: inputJsonSchema(searchInputs.paperTypes),
  paperMembers: inputJsonSchema(searchInputs.paperMembersWithData),
  registryEntries: inputJsonSchema(searchInputs.registryEntries),
  commands: inputJsonSchema(searchInputs.commands),
  resourcepackModels: inputJsonSchema(searchInputs.resourcepackModels),
  resourcepackAssets: inputJsonSchema(searchInputs.resourcepackAssets),
};
