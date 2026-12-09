import type { SamplePreset } from '../types';

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'dummyjson-openapi',
    title: 'E-Commerce & Auth API',
    badge: 'OpenAPI 3.0 YAML',
    mode: 'openapi',
    description: 'Live DummyJSON endpoints (GET product, search, create product, auth login with strict 400/404 validation).',
    content: `openapi: 3.0.3
info:
  title: DummyJSON E-Commerce & Auth API
  version: 1.0.0
  description: Live public REST API supporting product catalog queries, creation, and strict credential validation.
servers:
  - url: https://dummyjson.com
paths:
  /products/{id}:
    get:
      summary: Get single product by ID
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: integer
            minimum: 1
            example: 1
      responses:
        '200':
          description: Product object with id, title, and price
        '404':
          description: Product not found
  /products/search:
    get:
      summary: Search products catalog
      parameters:
        - name: q
          in: query
          required: true
          schema:
            type: string
            minLength: 1
            maxLength: 60
            example: phone
        - name: limit
          in: query
          required: false
          schema:
            type: integer
            minimum: 1
            maximum: 30
            example: 5
      responses:
        '200':
          description: Matching product list
  /products/add:
    post:
      summary: Create a new product item
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required:
                - title
                - price
              properties:
                title:
                  type: string
                  minLength: 2
                  maxLength: 80
                  example: Ergonomic Mechanical Keyboard
                price:
                  type: number
                  minimum: 1
                  example: 129
                category:
                  type: string
                  example: accessories
      responses:
        '201':
          description: Created product record
  /auth/login:
    post:
      summary: Authenticate user and issue token
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required:
                - username
                - password
              properties:
                username:
                  type: string
                  example: emilys
                password:
                  type: string
                  example: emilyspass
      responses:
        '200':
          description: Authenticated session with accessToken
        '400':
          description: Missing or invalid credentials`
  },
  {
    id: 'jsonplaceholder-openapi',
    title: 'JSONPlaceholder Posts API',
    badge: 'OpenAPI 3.0 JSON',
    mode: 'openapi',
    description: 'Live JSONPlaceholder REST API in JSON format — great for seeing both passing tests and lenient-schema findings.',
    content: JSON.stringify(
      {
        openapi: '3.0.0',
        info: {
          title: 'JSONPlaceholder Blog Posts API',
          version: '1.0.0'
        },
        servers: [{ url: 'https://jsonplaceholder.typicode.com' }],
        paths: {
          '/posts': {
            get: {
              summary: 'List blog posts with optional pagination',
              parameters: [
                {
                  name: '_limit',
                  in: 'query',
                  required: false,
                  schema: { type: 'integer', minimum: 1, maximum: 20, example: 5 }
                }
              ],
              responses: { '200': { description: 'Array of blog posts' } }
            },
            post: {
              summary: 'Publish a new blog post',
              requestBody: {
                required: true,
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      required: ['title', 'body', 'userId'],
                      properties: {
                        title: { type: 'string', minLength: 3, maxLength: 100, example: 'Automated API Testing with AI' },
                        body: { type: 'string', example: 'Validating happy, boundary, and negative paths automatically.' },
                        userId: { type: 'integer', minimum: 1, example: 1 }
                      }
                    }
                  }
                }
              },
              responses: {
                '201': { description: 'Post created' },
                '400': { description: 'Validation error when required fields are missing' }
              }
            }
          },
          '/posts/{id}': {
            get: {
              summary: 'Fetch a single blog post by ID',
              parameters: [
                {
                  name: 'id',
                  in: 'path',
                  required: true,
                  schema: { type: 'integer', minimum: 1, example: 1 }
                }
              ],
              responses: {
                '200': { description: 'Single post object' },
                '404': { description: 'Post not found' }
              }
            }
          }
        }
      },
      null,
      2
    )
  },
  {
    id: 'natural-todos-users',
    title: 'Users & Todos Microservice',
    badge: 'Plain-Text Spec',
    mode: 'natural',
    description: 'Hand-written endpoint description showing how plain-English notes turn into executable tests.',
    content: `# Users & Todos API Specification (Hand-Written Notes)

1. GET https://jsonplaceholder.typicode.com/users/{id}
   - Summary: Retrieve user profile details by numeric user id (example id: 1)
   - Required path param: id (integer)
   - Expected: 200 OK with JSON field "email", or 404 when user id does not exist.

2. GET https://jsonplaceholder.typicode.com/todos?_limit=5&completed=false
   - Summary: Filter pending todo items with query limit
   - Query params: _limit (integer, 1..20), completed (boolean)
   - Expected: 200 OK returning JSON list.

3. POST https://dummyjson.com/todos/add
   - Summary: Create a new todo task item
   - Required JSON body: { "todo": "Ship GenHacks API test suite", "completed": false, "userId": 5 }
   - Expected: 201 Created with JSON field "todo", or 400 if userId is invalid/missing.`
  }
];
