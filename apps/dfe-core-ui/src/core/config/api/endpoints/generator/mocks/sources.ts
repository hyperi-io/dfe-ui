import { ApiErrorResponseBody } from '@/core/config/api/client';
import { TSourceFlow } from '@/core/hooks/sources/useFetchSourceFlow/types';
import { TSourceLag } from '@/core/hooks/sources/useFetchSourceLag/types';
import { TBulkActionSourcesResponse } from '@/core/hooks/useBulkActionSources/types';
import { TCatalogueBulkSourceResponse } from '@/core/hooks/useCreateBulkSourceFromCatalogue/types';
import { TInfiniteFilteredSourceCatalogueTagsResponse } from '@/core/hooks/useFetchInfiniteFilteredSourceCatalogueTags/types';
import { TSourceListResponse } from '@/core/hooks/useFetchInfiniteFilteredSources/types';
import { TSourceCataloguesResponse } from '@/core/hooks/useFetchInfiniteSourceCatalogues/types';
import { TReservedSourceNamesResponse } from '@/core/hooks/useFetchReservedSourceNames/types';
import { TTableEnginesResponse } from '@/core/hooks/useFetchTableEngines/types';
import { TSourceBuildResponse } from '@/Sources/hooks/useBuildSource/types';
import { TCreateSourceResponse } from '@/Sources/hooks/useCreateSource/types';
import { TSourceDeployResponse } from '@/Sources/hooks/useDeploySource/types';
import { TSourceColumnsResponse } from '@/Sources/hooks/useFetchInfiniteSourceColumns/types';
import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import { TSourcePatchResponse } from '@/Sources/hooks/usePatchSource/types';
import { TSourcePlanResponse } from '@/Sources/hooks/usePlanSource/types';
import { TSourceUpdateResponse } from '@/Sources/hooks/useUpdateSource/types';
import { http, HttpResponse } from 'msw';
import {
  DEFAULT_VALIDATION_ERROR,
  TValidationError,
} from './endpoints.generator.mocks.types';

export const OKTA_CATALOGUE_ENTRY: TSourceCataloguesResponse['items'][number] =
  {
    name: 'okta',
    display_name: 'Okta system log',
    description: 'The system data stream of the Elastic okta integration.',
    package: 'okta',
    data_stream: 'system',
    dataset: 'okta.system',
    datasets: ['okta.system'],
    intakes: ['beats', 'fetcher'],
    default_intake: 'fetcher',
    has_schema: true,
    engine: 'elastic',
    variant: 'filebeat.okta.default',
    variants: ['filebeat.okta.default'],
    availability: 'available',
    availability_reason:
      "the deployed 'dfe-transform-elastic' ships 'filebeat.okta.default'",
    runnable: true,
    runnable_reason: 'string',
    runnable_intakes: ['beats'],
  };

export const sources = {
  default: {
    mockedUrl: '/api/v1/sources',
    get: {
      success: ({
        mockedResponse = {
          items: [
            {
              name: 'string',
              resource_type: 'custom',
              display_name: 'string',
              description: 'string',
              enabled: true,
              current: 'string',
              versions: ['string'],
              deployed_version: 'string',
              updated_at: 'string',
              header_type: 'string',
              has_transform: false,
              has_fetcher: false,
              origin: 'receiver',
              state: 'active',
              current_table_topic_type: 'own',
            },
          ],
          objects: {
            items: [],
            children: {},
          },
          total_size: 0,
          next_page_token: null,
        },
      }: {
        mockedResponse?: TSourceListResponse;
      } = {}) =>
        http.get(sources.default.mockedUrl, () => {
          return HttpResponse.json(mockedResponse);
        }),
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
      }: {
        mockedResponse?: TValidationError;
        status?: number;
      } = {}) => {
        return http.get(sources.default.mockedUrl, () => {
          return HttpResponse.json(mockedResponse, { status });
        });
      },
    },
    post: {
      success: ({
        mockedResponse = {
          review_required: false,
          source: 'string',
          message: 'ok',
          current: 'string',
          versions: ['string'],
        },
      }: {
        mockedResponse?: TCreateSourceResponse;
      } = {}) => {
        return http.post(sources.default.mockedUrl, () => {
          return HttpResponse.json(mockedResponse);
        });
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
      }: {
        mockedResponse?: TValidationError;
        status?: number;
      } = {}) => {
        return http.post(sources.default.mockedUrl, () => {
          return HttpResponse.json(mockedResponse, { status });
        });
      },
    },
  },
  catalogue: {
    mockedUrl: '/api/v1/sources/catalogue',
    get: {
      success: ({
        mockedResponse = {
          items: [OKTA_CATALOGUE_ENTRY],
          total_size: 1,
          next_page_token: null,
        },
      }: {
        mockedResponse?: TSourceCataloguesResponse;
      } = {}) => {
        // The engine filters by `engine` without regard to case, and its total counts the filtered entries.
        return http.get(sources.catalogue.mockedUrl, ({ request }) => {
          const engine = new URL(request.url).searchParams.get('engine');
          if (!engine) return HttpResponse.json(mockedResponse);
          const items = mockedResponse.items.filter(
            (entry) => entry.engine?.toLowerCase() === engine.toLowerCase(),
          );
          return HttpResponse.json({
            ...mockedResponse,
            items,
            total_size: items.length,
          });
        });
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
      }: {
        mockedResponse?: TValidationError;
        status?: number;
      } = {}) => {
        return http.get(sources.catalogue.mockedUrl, () => {
          return HttpResponse.json(mockedResponse, { status });
        });
      },
    },
  },
  reservedNames: {
    mockedUrl: '/api/v1/sources/reserved-names',
    get: {
      success: ({
        mockedResponse = {
          items: ['alert_state', 'detection', 'dlq', 'main', 'repository'],
          total_size: 5,
          next_page_token: null,
        },
      }: {
        mockedResponse?: TReservedSourceNamesResponse;
      } = {}) => {
        return http.get(sources.reservedNames.mockedUrl, () => {
          return HttpResponse.json(mockedResponse);
        });
      },
    },
  },
  engines: {
    mockedUrl: '/api/v1/sources/engines',
    get: {
      success: ({
        mockedResponse = {
          items: [
            {
              name: 'MergeTree',
              description: 'Keeps every row as inserted.',
              arguments: 'none',
              argument_hint: '',
            },
            {
              name: 'ReplacingMergeTree',
              description: 'Keeps the latest row per sorting key.',
              arguments: 'optional',
              argument_hint: 'version_column[, is_deleted_column]',
            },
            {
              name: 'CollapsingMergeTree',
              description: 'Cancels row pairs whose sign column is 1 and -1.',
              arguments: 'required',
              argument_hint: 'sign_column',
            },
          ],
          total_size: 3,
          next_page_token: null,
        },
      }: {
        mockedResponse?: TTableEnginesResponse;
      } = {}) => {
        return http.get(sources.engines.mockedUrl, () => {
          return HttpResponse.json(mockedResponse);
        });
      },
    },
  },
  fromCatalogue: {
    mockedUrl: '/api/v1/sources/from-catalogue',
    post: {
      success: ({
        mockedResponse = {
          review_required: false,
          created: [
            {
              entry: 'okta',
              source: 'okta',
              current: '1.0.0',
              versions: ['1.0.0'],
            },
          ],
          failed: [
            {
              entry: 'not_okta',
              source: 'not_okta',
              code: 'source_error',
              message: 'source error',
            },
          ],
          apps_synced: [],
          apps_sync_error: null,
          restart_required: ['okta'],
        },
      }: {
        mockedResponse?: TCatalogueBulkSourceResponse;
        entry?: string;
      } = {}) => {
        return http.post(sources.fromCatalogue.mockedUrl, () => {
          return HttpResponse.json(mockedResponse);
        });
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
        entry = 'okta',
      }: {
        mockedResponse?: TValidationError;
        status?: number;
        entry?: string;
      } = {}) => {
        return http.post(
          sources.fromCatalogue.mockedUrl.replace('{entry}', entry),
          () => {
            return HttpResponse.json(mockedResponse, { status });
          },
        );
      },
    },
  },
  source: {
    mockedUrl: '/api/v1/sources/{name}',
    get: {
      success: ({
        mockedResponse = {
          source: 'source',
          resource_type: 'custom',
          enabled: true,
          display_name: 'string',
          description: 'string',
          current: 'string',
          versions: ['1.0.0'],
          selected: '1.0.0',
          previous_deployed_versions: ['1.0.0'],
          state: 'active',
          current_table_topic_type: 'own',
          version: {
            origin: 'receiver',
            date_time: 'string',
            archive: false,
            header: {
              type: 'string',
              version: 'string',
            },
            schema: {
              meta_schema: 'string',
              meta_schema_version: 'string',
              ttl_days: 0,
              engine: 'string',
            },
            fetcher: {
              source_type: 'crates_io',
              topic: 'own',
              config: {
                crates: ['dfe-fetcher'],
                interval_secs: 3600,
                token: 'env:CRATES_TOKEN',
              },
            },
            transform: {
              engine: 'string',
              config_file: 'string',
              env: {
                string: 'string',
              },
              files: ['string'],
            },
            match: {
              field: 'string',
              operator: 'equals',
              value: 'string',
              negate: false,
            },
          },
        },
        name = 'source',
      }: {
        mockedResponse?: TSourceVersionDetail;
        name?: string;
      } = {}) => {
        return http.get(
          sources.source.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse);
          },
        );
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
        name = 'source',
      }: {
        mockedResponse?: TValidationError;
        status?: number;
        name?: string;
      } = {}) => {
        return http.get(
          sources.source.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse, { status });
          },
        );
      },
    },
    put: {
      success: ({
        mockedResponse = {
          review_required: false,
          source: 'string',
          message: 'ok',
          current: 'string',
          versions: ['string'],
        },
        name = 'source',
      }: {
        mockedResponse?: TSourceUpdateResponse;
        name?: string;
      } = {}) => {
        return http.put(
          sources.source.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse);
          },
        );
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
        name = 'source',
      }: {
        mockedResponse?: TValidationError;
        status?: number;
        name?: string;
      } = {}) => {
        return http.put(
          sources.source.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse, { status });
          },
        );
      },
    },
    patch: {
      success: ({
        mockedResponse = {
          review_required: false,
          source: 'string',
          message: 'ok',
          current: 'string',
          versions: ['string'],
        },
        name = 'source',
      }: {
        mockedResponse?: TSourcePatchResponse;
        name?: string;
      } = {}) => {
        return http.patch(
          sources.source.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse);
          },
        );
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
        name = 'source',
      }: {
        mockedResponse?: TValidationError;
        status?: number;
        name?: string;
      } = {}) => {
        return http.patch(
          sources.source.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse, { status });
          },
        );
      },
    },
    delete: {
      success: ({ name = 'source' }: { name?: string } = {}) => {
        return http.delete(
          sources.source.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json({});
          },
        );
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
        name = 'source',
      }: {
        mockedResponse?: TValidationError;
        status?: number;
        name?: string;
      } = {}) => {
        return http.delete(
          sources.source.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse, { status });
          },
        );
      },
    },
  },
  sourceFlow: {
    mockedUrl: '/api/v1/sources/{name}/flow',
    get: {
      success: ({
        mockedResponse = {
          source: 'source',
          transport: 'bus',
          carrier: 'kafka',
          origin: 'receiver',
          input: 'tags.collector.type equals source',
          transform: {
            engine: 'vrl',
            app: 'dfe-transform-vrl',
            instance: 'dfe-transform-vrl-source',
            variant: null,
            endpoint: null,
            topics: ['source_land', 'source_load'],
            consumer_group: 'dfe-transform-vrl-source',
          },
          outputs: { loader: 'source_load', archive: false },
          table: 'source',
        },
        name = 'source',
      }: {
        mockedResponse?: TSourceFlow;
        name?: string;
      } = {}) => {
        return http.get(
          sources.sourceFlow.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse);
          },
        );
      },
      // A refused flow answers with the engine's ErrorResponse, not a field
      // validation error: what refused is a stage, and the detail names it.
      error: ({
        mockedResponse = {
          type: 'about:blank',
          title: 'Unprocessable Content',
          status: 422,
          code: 'flow_error',
          detail: 'the flow cannot run as declared',
        },
        status = 422,
        name = 'source',
      }: {
        mockedResponse?: ApiErrorResponseBody;
        status?: number;
        name?: string;
      } = {}) => {
        return http.get(
          sources.sourceFlow.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse, { status });
          },
        );
      },
    },
  },
  sourceLag: {
    mockedUrl: '/api/v1/sources/{name}/lag',
    get: {
      success: ({
        mockedResponse = {
          source: 'source',
          consumer_group: 'dfe-external-source',
          topic: 'source_land',
          lag: 12,
          committed: true,
          state: 'stable',
          members: 1,
          error: null,
        },
        name = 'source',
      }: {
        mockedResponse?: TSourceLag;
        name?: string;
      } = {}) => {
        return http.get(
          sources.sourceLag.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse);
          },
        );
      },
    },
  },
  sourceColumns: {
    mockedUrl: '/api/v1/sources/{name}/columns',
    get: {
      success: ({
        mockedResponse = {
          items: [],
          total_size: 0,
          next_page_token: null,
        },
        source_name = 'source',
      }: {
        mockedResponse?: TSourceColumnsResponse;
        source_name?: string;
      } = {}) => {
        return http.get(
          sources.sourceColumns.mockedUrl.replace('{name}', source_name),
          () => {
            return HttpResponse.json(mockedResponse);
          },
        );
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
        source_name = 'source',
      }: {
        mockedResponse?: TValidationError;
        status?: number;
        source_name?: string;
      } = {}) => {
        return http.get(
          sources.sourceColumns.mockedUrl.replace('{name}', source_name),
          () => {
            return HttpResponse.json(mockedResponse, { status });
          },
        );
      },
    },
  },
  sourceBuild: {
    mockedUrl: '/api/v1/sources/{name}/build',
    post: {
      success: ({
        mockedResponse = {
          source_name: 'source',
          version: 'string',
          columns: [],
          ddl: {
            source_name: 'source',
            create_table: 'string',
            views: {
              view1: 'string',
              view2: 'string',
            },
          },
        },
        source_name = 'source',
      }: {
        mockedResponse?: TSourceBuildResponse;
        source_name?: string;
      } = {}) => {
        return http.post(
          sources.sourceBuild.mockedUrl.replace('{name}', source_name),
          () => {
            return HttpResponse.json(mockedResponse);
          },
        );
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
        source_name = 'source',
      }: {
        mockedResponse?: TValidationError;
        status?: number;
        source_name?: string;
      } = {}) => {
        return http.post(
          sources.sourceBuild.mockedUrl.replace('{name}', source_name),
          () => {
            return HttpResponse.json(mockedResponse, { status });
          },
        );
      },
    },
  },
  sourceVersion: {
    mockedUrl: '/api/v1/sources/{name}/versions/{version}',
    get: {
      success: ({
        mockedResponse = {
          source: 'source',
          resource_type: 'custom',
          display_name: 'string',
          description: 'string',
          enabled: true,
          current: 'string',
          deployed_version: 'string',
          selected: 'string',
          versions: ['string'],
          state: 'active',
          current_table_topic_type: 'own',
          version: {
            origin: 'receiver',
            date_time: 'string',
            archive: false,
            header: {
              type: 'string',
              version: 'string',
            },
            schema: {
              meta_schema: 'string',
              meta_schema_version: 'string',
              ttl_days: 0,
              engine: 'string',
            },
            fetcher: {
              source_type: 'crates_io',
              topic: 'own',
              config: {
                crates: ['dfe-fetcher'],
                interval_secs: 3600,
                token: 'env:CRATES_TOKEN',
              },
            },
            transform: {
              engine: 'string',
              config_file: 'string',
              env: {
                string: 'string',
              },
              files: ['string'],
            },
            match: {
              field: 'string',
              operator: 'equals',
              value: 'string',
              negate: false,
            },
          },
        },
        name = 'source',
        version = '1.0.0',
      }: {
        mockedResponse?: TSourceVersionDetail;
        name?: string;
        version?: string;
      } = {}) => {
        return http.get(
          sources.sourceVersion.mockedUrl
            .replace('{name}', name)
            .replace('{version}', version),
          () => {
            return HttpResponse.json(mockedResponse);
          },
        );
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
        name = 'source',
      }: {
        mockedResponse?: TValidationError;
        status?: number;
        name?: string;
      } = {}) => {
        return http.get(
          sources.sourceVersion.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse, { status });
          },
        );
      },
    },
  },
  bulk: {
    mockedUrl: '/api/v1/sources/bulk',
    post: {
      success: ({
        mockedResponse = {
          review_required: false,
          action: 'string',
          succeeded: ['string'],
          deployments: [
            {
              source: 'string',
              version: 'string',
              operation: 'operations/string',
              kind: 'string',
            },
          ],
        },
      }: {
        mockedResponse?: TBulkActionSourcesResponse;
      } = {}) => {
        return http.post(sources.bulk.mockedUrl, () => {
          return HttpResponse.json(mockedResponse);
        });
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
      }: {
        mockedResponse?: TValidationError;
        status?: number;
      } = {}) => {
        return http.post(sources.bulk.mockedUrl, () => {
          return HttpResponse.json(mockedResponse, { status });
        });
      },
    },
  },
  seed: {
    mockedUrl: '/api/v1/sources/seed',
    post: {
      success: () => {
        console.error('Not implemented');
      },
    },
  },
  plan: {
    mockedUrl: '/api/v1/sources/{name}/plan',
    get: {
      success: ({
        mockedResponse = {
          source_name: 'string',
          version: 'string',
          planned_at: 'string',
          table_exists: true,
          validation_errors: ['string'],
          statements: ['string'],
          ddl: {
            source_name: 'string',
            create_table: 'string',
            views: {
              view1: 'string',
              view2: 'string',
            },
          },
          ready: true,
        },
        name = 'source',
      }: {
        mockedResponse?: TSourcePlanResponse;
        name?: string;
      } = {}) => {
        return http.get(sources.plan.mockedUrl.replace('{name}', name), () => {
          return HttpResponse.json(mockedResponse);
        });
      },
    },
    post: {
      success: ({
        mockedResponse = {
          source_name: 'string',
          version: 'string',
          planned_at: 'string',
          table_exists: true,
          validation_errors: ['string'],
          statements: ['string'],
          ddl: {
            source_name: 'string',
            create_table: 'string',
            views: {
              view1: 'string',
              view2: 'string',
            },
          },
          ready: true,
        },
        name = 'source',
      }: {
        mockedResponse?: TSourcePlanResponse;
        name?: string;
      } = {}) => {
        return http.post(sources.plan.mockedUrl.replace('{name}', name), () => {
          return HttpResponse.json(mockedResponse);
        });
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
        name = 'source',
      }: {
        mockedResponse?: TValidationError;
        status?: number;
        name?: string;
      } = {}) => {
        return http.post(sources.plan.mockedUrl.replace('{name}', name), () => {
          return HttpResponse.json(mockedResponse, { status });
        });
      },
    },
  },
  deploy: {
    mockedUrl: '/api/v1/sources/{name}/deploy',
    post: {
      success: ({
        mockedResponse = {
          review_required: false,
          source_name: 'string',
          version: 'string',
          dry_run: false,
          applied: true,
          create_table: 'string',
          statements_applied: 0,
        },
        name = 'source',
      }: {
        mockedResponse?: TSourceDeployResponse;
        name?: string;
      } = {}) => {
        return http.post(
          sources.deploy.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse);
          },
        );
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
        name = 'source',
      }: {
        mockedResponse?: TValidationError;
        status?: number;
        name?: string;
      } = {}) => {
        return http.post(
          sources.deploy.mockedUrl.replace('{name}', name),
          () => {
            return HttpResponse.json(mockedResponse, { status });
          },
        );
      },
    },
  },
  catalogueTags: {
    mockedUrl: '/api/v1/sources/catalogue-tags',
    get: {
      success: ({
        mockedResponse = {
          items: [
            {
              id: 'string',
              name: 'string',
              description: 'string',
            },
          ],
          total_size: 1,
          next_page_token: null,
        },
      }: {
        mockedResponse?: TInfiniteFilteredSourceCatalogueTagsResponse;
      } = {}) => {
        return http.get(sources.catalogueTags.mockedUrl, () => {
          return HttpResponse.json(mockedResponse);
        });
      },
      error: ({
        mockedResponse = DEFAULT_VALIDATION_ERROR,
        status = 422,
      }: {
        mockedResponse?: TValidationError;
        status?: number;
      } = {}) => {
        return http.get(sources.catalogueTags.mockedUrl, () => {
          return HttpResponse.json(mockedResponse, { status });
        });
      },
    },
  },
};
