import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import {
  registerSchema,
  loginSchema,
} from '../validators/authSchemas';
import { initMedicineSchema } from '../validators/medicineSchemas';
import {
  transferCustodySchema,
  receiveAtPharmacySchema,
  deliverToPatientSchema,
  dispenseProductSchema,
} from '../validators/custodySchemas';
import { updateTelemetrySchema } from '../validators/telemetrySchemas';
import {
  invalidateSchema,
  issueRecallSchema,
} from '../validators/recallSchemas';
import {
  registerGatewaySchema,
  activateGatewaySchema,
  suspendGatewaySchema,
  revokeGatewaySchema,
  rotateKeySchema,
} from '../validators/gatewaySchemas';

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
});

const errorResponseSchema = registry.register(
  'ErrorResponse',
  z.object({
    error: z.string(),
    details: z.unknown().optional(),
  })
);

const genericOkSchema = registry.register(
  'GenericOkResponse',
  z.object({
    message: z.string(),
  }).passthrough()
);

const participantSchema = registry.register(
  'Participant',
  z.object({
    id: z.string(),
    email: z.string().email(),
    role: z.string(),
    organizationName: z.string(),
    status: z.string(),
  })
);

const authSuccessSchema = registry.register(
  'AuthSuccessResponse',
  z.object({
    message: z.string(),
    token: z.string(),
    participant: participantSchema,
  })
);

const healthSchema = registry.register(
  'HealthResponse',
  z.object({
    status: z.string(),
    timestamp: z.string(),
  })
);

const devicesListSchema = registry.register(
  'GatewayListResponse',
  z.object({
    devices: z.array(z.unknown()),
  })
);

const singleDeviceSchema = registry.register(
  'GatewaySingleResponse',
  z.object({
    device: z.unknown(),
  })
);

const provenanceSchema = registry.register(
  'ProvenanceResponse',
  z.object({
    medicine: z.unknown(),
    auditTrail: z.array(z.unknown()),
    chainIntegrity: z.unknown(),
  })
);

const custodyStatusSchema = registry.register(
  'CustodyStatusResponse',
  z.object({
    productID: z.string(),
    currentOwnerOrg: z.string(),
    currentState: z.string(),
  })
);

const withJsonBody = (schema: z.ZodTypeAny) => ({
  required: true,
  content: {
    'application/json': {
      schema,
    },
  },
});

const protectedRoute = {
  security: [{ bearerAuth: [] }],
};

registry.registerPath({
  method: 'get',
  path: '/health',
  summary: 'Health check',
  tags: ['System'],
  responses: {
    200: {
      description: 'Service health',
      content: {
        'application/json': {
          schema: healthSchema,
        },
      },
    },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/auth/register',
  summary: 'Register participant',
  tags: ['Auth'],
  request: {
    body: withJsonBody(registerSchema),
  },
  responses: {
    201: {
      description: 'Registration accepted',
      content: {
        'application/json': {
          schema: authSuccessSchema,
        },
      },
    },
    400: { description: 'Validation error', content: { 'application/json': { schema: errorResponseSchema } } },
    409: { description: 'Registration conflict', content: { 'application/json': { schema: errorResponseSchema } } },
    500: { description: 'Internal server error', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/auth/login',
  summary: 'Login participant',
  tags: ['Auth'],
  request: {
    body: withJsonBody(loginSchema),
  },
  responses: {
    200: {
      description: 'Login successful',
      content: {
        'application/json': {
          schema: authSuccessSchema,
        },
      },
    },
    400: { description: 'Validation error', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Invalid credentials', content: { 'application/json': { schema: errorResponseSchema } } },
    500: { description: 'Internal server error', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/medicine/init',
  summary: 'Create medicine digital twin',
  tags: ['Medicine'],
  ...protectedRoute,
  request: {
    body: withJsonBody(initMedicineSchema),
  },
  responses: {
    201: { description: 'Medicine pack created', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Validation error', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    409: { description: 'Already exists', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/custody/transfer',
  summary: 'Transfer custody',
  tags: ['Custody'],
  ...protectedRoute,
  request: {
    body: withJsonBody(transferCustodySchema),
  },
  responses: {
    200: { description: 'Transfer completed', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Validation or state error', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/custody/receive-at-pharmacy',
  summary: 'Receive at pharmacy',
  tags: ['Custody'],
  ...protectedRoute,
  request: {
    body: withJsonBody(receiveAtPharmacySchema),
  },
  responses: {
    200: { description: 'Received successfully', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Validation or state error', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/custody/deliver-to-patient',
  summary: 'Deliver to patient',
  tags: ['Custody'],
  ...protectedRoute,
  request: {
    body: withJsonBody(deliverToPatientSchema),
  },
  responses: {
    200: { description: 'Delivered successfully', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Validation or state error', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/custody/dispense',
  summary: 'Trigger custody update on dispensation',
  tags: ['Custody'],
  ...protectedRoute,
  request: {
    body: withJsonBody(dispenseProductSchema),
  },
  responses: {
    200: { description: 'Dispensation completed', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Validation or state error', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/custody/{productID}',
  summary: 'Check custody status by productID',
  tags: ['Custody'],
  request: {
    params: z.object({
      productID: z.string().min(1),
    }),
  },
  responses: {
    200: { description: 'Custody status returned', content: { 'application/json': { schema: custodyStatusSchema } } },
    400: { description: 'Validation error', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/telemetry/update',
  summary: 'Submit telemetry update',
  tags: ['Telemetry'],
  ...protectedRoute,
  request: {
    body: withJsonBody(updateTelemetrySchema),
  },
  responses: {
    200: { description: 'Telemetry accepted', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Validation or state error', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/recall/invalidate',
  summary: 'Invalidate one medicine pack',
  tags: ['Recall'],
  ...protectedRoute,
  request: {
    body: withJsonBody(invalidateSchema),
  },
  responses: {
    200: { description: 'Pack invalidated', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Validation or state error', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/recall/batch',
  summary: 'Issue batch recall',
  tags: ['Recall'],
  ...protectedRoute,
  request: {
    body: withJsonBody(issueRecallSchema),
  },
  responses: {
    200: { description: 'Batch recall completed', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Validation error', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/query/provenance/{productID}',
  summary: 'Query full provenance',
  tags: ['Query'],
  ...protectedRoute,
  request: {
    params: z.object({
      productID: z.string().min(1),
    }),
  },
  responses: {
    200: {
      description: 'Provenance payload',
      content: {
        'application/json': {
          schema: provenanceSchema,
        },
      },
    },
    400: { description: 'Invalid request', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/gateways/register',
  summary: 'Register gateway',
  tags: ['Gateways'],
  ...protectedRoute,
  request: {
    body: withJsonBody(registerGatewaySchema),
  },
  responses: {
    201: { description: 'Gateway registered', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Validation error', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    409: { description: 'Already exists', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/gateways/activate',
  summary: 'Activate gateway',
  tags: ['Gateways'],
  ...protectedRoute,
  request: {
    body: withJsonBody(activateGatewaySchema),
  },
  responses: {
    200: { description: 'Gateway activated', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Invalid state or validation', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/gateways/suspend',
  summary: 'Suspend gateway',
  tags: ['Gateways'],
  ...protectedRoute,
  request: {
    body: withJsonBody(suspendGatewaySchema),
  },
  responses: {
    200: { description: 'Gateway suspended', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Invalid state or validation', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/gateways/revoke',
  summary: 'Revoke gateway',
  tags: ['Gateways'],
  ...protectedRoute,
  request: {
    body: withJsonBody(revokeGatewaySchema),
  },
  responses: {
    200: { description: 'Gateway revoked', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Invalid state or validation', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/gateways/rotate-key',
  summary: 'Rotate gateway key',
  tags: ['Gateways'],
  ...protectedRoute,
  request: {
    body: withJsonBody(rotateKeySchema),
  },
  responses: {
    200: { description: 'Gateway key rotated', content: { 'application/json': { schema: genericOkSchema } } },
    400: { description: 'Invalid state or validation', content: { 'application/json': { schema: errorResponseSchema } } },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/gateways',
  summary: 'List gateways',
  tags: ['Gateways'],
  ...protectedRoute,
  responses: {
    200: {
      description: 'Gateway list',
      content: {
        'application/json': {
          schema: devicesListSchema,
        },
      },
    },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/gateways/{deviceID}',
  summary: 'Get one gateway',
  tags: ['Gateways'],
  ...protectedRoute,
  request: {
    params: z.object({
      deviceID: z.string().min(1),
    }),
  },
  responses: {
    200: {
      description: 'Gateway details',
      content: {
        'application/json': {
          schema: singleDeviceSchema,
        },
      },
    },
    401: { description: 'Unauthorized', content: { 'application/json': { schema: errorResponseSchema } } },
    403: { description: 'Forbidden', content: { 'application/json': { schema: errorResponseSchema } } },
    404: { description: 'Not found', content: { 'application/json': { schema: errorResponseSchema } } },
  },
});

export const openApiDocument = (() => {
  const generator = new OpenApiGeneratorV3(registry.definitions);
  return generator.generateDocument({
    openapi: '3.0.0',
    info: {
      title: 'Pharma DT API',
      version: '1.0.0',
      description: 'Runtime-generated OpenAPI documentation from Zod schemas.',
    },
    servers: [{ url: '/' }],
  });
})();
