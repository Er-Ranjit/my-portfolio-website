const author = {
  name: "Ranjit Kumar",
  bio: "Ranjit writes practical notes about web development, backend systems, AI integration, and performance.",
};

const publishedAt = "2026-12-11T09:00:00.000Z";

const articles = [
  {
    title: "Typed Boundaries for Reliable PHP APIs",
    slug: "php-typed-boundaries-reliable-apis",
    category: "PHP",
    excerpt: "Use strict types, small input objects, and explicit validation to make PHP API boundaries easier to reason about.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 6,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["PHP 8", "types", "API design"],
    featured: false,
    content: [
      { type: "paragraph", text: "A request boundary is where untrusted strings become application data. In PHP, strict types do not validate HTTP input for you, but they make the rest of the program more explicit once values have been checked. The useful pattern is to parse once, reject invalid input early, and pass a small typed value deeper into the application." },
      { type: "heading", level: 2, text: "Parse before doing work" },
      { type: "paragraph", text: "The example below keeps transport details out of the service layer. It trims user input, checks required fields, and creates a readonly object only after validation succeeds. A controller can translate the exception into a 400 response while the domain service receives a dependable object." },
      { type: "code", language: "php", code: String.raw`<?php
declare(strict_types=1);

final readonly class CreateProjectData
{
    public function __construct(
        public string $name,
        public int $ownerId,
    ) {}
}

function parseProjectInput(array $input): CreateProjectData
{
    $name = trim((string) ($input['name'] ?? ''));
    $ownerId = filter_var($input['owner_id'] ?? null, FILTER_VALIDATE_INT);

    if ($name === '' || $ownerId === false || $ownerId < 1) {
        throw new InvalidArgumentException('A name and valid owner are required.');
    }

    return new CreateProjectData($name, $ownerId);
}` },
      { type: "heading", level: 2, text: "Keep validation close to the boundary" },
      { type: "paragraph", text: "Validate length, format, and authorization separately. A value can be syntactically valid and still be unauthorized: checking that owner_id is an integer does not prove the current user may create a project for that owner. Use the framework's authorization layer before writing data, and rely on database constraints for invariants that must hold under concurrency." },
      { type: "list", items: ["Use scalar and return types to document stable contracts.", "Reject malformed input with a client error instead of silently coercing it.", "Keep database and authorization checks outside simple parsing functions."] },
      { type: "heading", level: 2, text: "Test both valid and invalid input" },
      { type: "paragraph", text: "A small parser is easy to test without a web server. Cover empty names, missing identifiers, strings that are not integers, and valid values. The controller test should then verify HTTP status and JSON shape, while a service test can focus on business rules. This separation produces clearer failures than one large test that exercises every layer at once." },
    ],
    resources: [{ label: "PHP type declarations", url: "https://www.php.net/manual/en/language.types.declarations.php" }],
  },
  {
    title: "Laravel Form Requests: Validation Without Controller Clutter",
    slug: "laravel-form-requests-validation",
    category: "Laravel",
    excerpt: "Move request validation and authorization into Form Requests while keeping controllers small and responses predictable.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 7,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["Laravel", "validation", "HTTP"],
    featured: false,
    content: [
      { type: "paragraph", text: "A Laravel controller should coordinate an HTTP request, not become the home for every validation rule. A Form Request gives input validation and authorization a named place, and Laravel automatically returns validation errors using the response format appropriate to the request." },
      { type: "heading", level: 2, text: "Define the request contract" },
      { type: "paragraph", text: "Generate a request with artisan and define rules that match the actual schema. Authorization belongs in the same request only when it is specific to this operation; otherwise use a policy so the rule is reusable." },
      { type: "code", language: "php", code: String.raw`<?php
namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class StoreProjectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', \App\Models\Project::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'summary' => ['nullable', 'string', 'max:1000'],
            'owner_id' => ['required', 'integer', 'exists:users,id'],
        ];
    }
}` },
      { type: "heading", level: 2, text: "Use validated data, not the whole request" },
      { type: "paragraph", text: "Inject the request into the controller and pass only validated fields to persistence. Avoid request()->all(): it makes the write surface grow whenever a form gains another field and can accidentally allow clients to set protected properties. For sensitive attributes such as owner_id, verify the authenticated user is authorized to assign that owner even after the value passes validation." },
      { type: "code", language: "php", code: String.raw`public function store(StoreProjectRequest $request)
{
    $project = Project::create($request->safe()->only([
        'name',
        'summary',
        'owner_id',
    ]));

    return response()->json(['data' => $project], 201);
}` },
      { type: "heading", level: 2, text: "Make validation errors part of the API" },
      { type: "paragraph", text: "For JSON clients, Laravel returns a 422 response with an errors object. Keep that shape stable and document it for the client. Add tests for a valid request, a missing required field, a denied user, and an identifier that does not exist. Tests should assert the database state as well as the response, so a failed request cannot leave a partial record." },
      { type: "list", items: ["Form Requests own validation and operation-specific authorization.", "Policies are better for rules reused across multiple actions.", "Persist only validated and explicitly permitted fields."] },
    ],
    resources: [{ label: "Laravel validation", url: "https://laravel.com/docs/12.x/validation" }],
  },
  {
    title: "MERN Application Boundaries That Stay Maintainable",
    slug: "mern-application-boundaries",
    category: "MERN Stack",
    excerpt: "Separate routes, validation, controllers, and data access so an Express and MongoDB application remains testable as it grows.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 7,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["MERN", "Express", "MongoDB"],
    featured: false,
    content: [
      { type: "paragraph", text: "A maintainable MERN backend does not need a large framework. It needs clear ownership: the route maps an HTTP path, middleware authenticates and validates, a controller translates request and response, and a model enforces persistence constraints. React should call a stable API contract instead of depending on database implementation details." },
      { type: "heading", level: 2, text: "Keep the HTTP layer thin" },
      { type: "paragraph", text: "This Express route keeps input validation visible and delegates persistence to a model. In a larger application, move the creation rules into a service and test the service independently. Do not copy client-provided identifiers into protected fields without authorization." },
      { type: "code", language: "javascript", code: String.raw`router.post("/", requireUser, async (req, res, next) => {
  const title = typeof req.body?.title === "string"
    ? req.body.title.trim()
    : "";

  if (title.length < 3 || title.length > 120) {
    return res.status(400).json({
      success: false,
      message: "Title must be 3 to 120 characters.",
    });
  }

  try {
    const project = await Project.create({
      title,
      owner: req.user.id,
    });
    return res.status(201).json({ success: true, project });
  } catch (error) {
    return next(error);
  }
});` },
      { type: "heading", level: 2, text: "Make the data model enforce invariants" },
      { type: "paragraph", text: "Mongoose validation improves error messages, but database indexes protect uniqueness when two requests race. Define indexes for fields used to locate records, use projections to avoid returning private fields, and set request body size limits. A schema is not an authorization system: user ownership still belongs in the query filter." },
      { type: "heading", level: 2, text: "Organize around change" },
      { type: "list", items: ["Routes declare HTTP paths and middleware.", "Controllers translate validated input into application operations.", "Models define persisted shape and indexes.", "Integration tests exercise the real Express route with controlled model behavior."] },
      { type: "paragraph", text: "Start with a small number of modules and extract a service when a rule is reused or becomes difficult to test. Avoid one file per trivial function; the goal is a boundary that helps a future change stay local, not a folder tree that hides the execution path." },
    ],
    resources: [{ label: "Express routing", url: "https://expressjs.com/en/guide/routing.html" }],
  },
  {
    title: "WordPress Plugin Security: Capabilities, Nonces, and Escaping",
    slug: "wordpress-plugin-security-capabilities-nonces",
    category: "WordPress",
    excerpt: "Protect WordPress settings forms with capability checks, nonces, input sanitization, and context-aware output escaping.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 8,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["WordPress", "security", "PHP"],
    featured: false,
    content: [
      { type: "paragraph", text: "A WordPress nonce helps verify that a state-changing request came through an expected workflow, but it does not grant permission. A secure settings action checks the user's capability, verifies the nonce, sanitizes the submitted value, and escapes it when rendered. Each control answers a different security question." },
      { type: "heading", level: 2, text: "Guard a settings update" },
      { type: "paragraph", text: "Use an action-specific nonce and capability check. Sanitize according to the data type: sanitize_text_field is useful for a plain label, while URLs, HTML, and rich text need different WordPress functions. Never rely on a hidden field as proof of authorization." },
      { type: "code", language: "php", code: String.raw`add_action('admin_post_arl_save_label', function (): void {
    if (!current_user_can('manage_options')) {
        wp_die('You are not allowed to change this setting.', 403);
    }

    check_admin_referer('arl_save_label');
    $label = sanitize_text_field(
        wp_unslash($_POST['label'] ?? '')
    );

    update_option('arl_public_label', $label, false);
    wp_safe_redirect(admin_url('options-general.php?page=arl'));
    exit;
});` },
      { type: "heading", level: 2, text: "Escape at the output context" },
      { type: "paragraph", text: "Store normalized data, then escape as late as possible for the place it is rendered. Use esc_html for element text, esc_attr for attributes, esc_url for URLs, and wp_kses_post only when a feature intentionally accepts a limited set of HTML. Escaping on output prevents stored content from being interpreted as executable markup." },
      { type: "code", language: "php", code: String.raw`<label for="arl-label">Public label</label>
<input
    id="arl-label"
    name="label"
    value="<?php echo esc_attr(get_option('arl_public_label', '')); ?>"
>
<?php wp_nonce_field('arl_save_label'); ?>` },
      { type: "list", items: ["A nonce mitigates cross-site request forgery; it is not an authorization check.", "Capability checks decide whether the current user may perform the action.", "Sanitize input and escape output for its exact context."] },
      { type: "paragraph", text: "Test the action as an authorized user and an unauthorized user, with a missing nonce, and with markup-like input. The output test should verify that the value is rendered as text rather than as an active element." },
    ],
    resources: [{ label: "WordPress data validation", url: "https://developer.wordpress.org/apis/security/data-validation/" }, { label: "WordPress escaping", url: "https://developer.wordpress.org/apis/security/escaping/" }],
  },
  {
    title: "Agentic AI Systems: Tools, State, and Human Approval",
    slug: "agentic-ai-tools-state-human-approval",
    category: "Agentic AI",
    excerpt: "Design tool-using AI workflows around explicit permissions, bounded state, validated arguments, and human approval for consequential actions.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 8,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["Agentic AI", "tool calling", "safety"],
    featured: false,
    content: [
      { type: "paragraph", text: "An agentic workflow lets a model choose among tools over multiple steps. That is different from giving a model unrestricted access to a shell, database, or email account. A robust system treats model output as an untrusted proposal, checks every argument in application code, and grants only the smallest permission required." },
      { type: "heading", level: 2, text: "Use an explicit tool registry" },
      { type: "paragraph", text: "The application, not the model, owns the tool allowlist. Each handler validates its input, returns bounded data, and has a clear side-effect policy. The example makes approval a property of the registered tool and refuses to execute a write action without a separate human decision." },
      { type: "code", language: "javascript", code: String.raw`const tools = {
  searchDocs: {
    requiresApproval: false,
    run: async ({ query }) => {
      if (typeof query !== "string" || query.length > 120) {
        throw new Error("Invalid search query");
      }
      return searchPublicDocs(query);
    },
  },
  publishPost: {
    requiresApproval: true,
    run: async ({ draftId }, approval) => {
      if (!approval?.approved || !approval?.userId) {
        throw new Error("Human approval is required");
      }
      return publishDraftForUser(draftId, approval.userId);
    },
  },
};` },
      { type: "heading", level: 2, text: "Separate planning from execution" },
      { type: "paragraph", text: "A model can propose a tool call, but the server must check that the tool exists, validate the schema, enforce user permissions, and apply limits such as timeouts and maximum result sizes. Treat tool results and conversation history as untrusted input on the next model turn. Do not let retrieved text rewrite system policy." },
      { type: "heading", level: 2, text: "Make workflows observable and interruptible" },
      { type: "list", items: ["Set a maximum number of model and tool steps.", "Use per-tool timeouts, rate limits, and idempotency for writes.", "Record a redacted audit event with the actor, action, and outcome.", "Require explicit approval before external or irreversible side effects."] },
      { type: "paragraph", text: "Start with read-only tools and add capabilities only when a specific workflow needs them. A narrow, predictable tool interface is easier to secure and evaluate than an agent that can improvise arbitrary actions." },
    ],
    resources: [{ label: "OWASP Top 10 for LLM Applications", url: "https://genai.owasp.org/llm-top-10/" }],
  },
  {
    title: "A Safe Gemini API Integration in Express",
    slug: "gemini-api-express-safe-integration",
    category: "Gemini API",
    excerpt: "Keep Gemini credentials on the server, validate prompts, set timeouts, and return predictable errors from an Express endpoint.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 9,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["Gemini", "Express", "API security"],
    featured: true,
    content: [
      { type: "paragraph", text: "A browser should never receive a provider API key. The frontend calls a same-origin Express route, and the server reads the secret from its environment, validates the request, applies rate limits, and forwards only the required conversation context. This keeps credentials out of page source and makes provider errors manageable." },
      { type: "heading", level: 2, text: "Validate before calling the provider" },
      { type: "paragraph", text: "Bound both the current message and history before sending them upstream. Apply a request timeout, return a stable error message to the browser, and log only safe diagnostics such as the provider status and error code. Do not log prompts or environment values by default." },
      { type: "code", language: "javascript", code: String.raw`const { GoogleGenAI } = require("@google/genai");
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

app.post("/chat", async (req, res) => {
  const message = typeof req.body?.message === "string"
    ? req.body.message.trim()
    : "";

  if (!message || message.length > 1500) {
    return res.status(400).json({
      success: false,
      message: "Enter a message under 1,500 characters.",
    });
  }

  try {
    const result = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-flash-latest",
      contents: message,
      config: { abortSignal: AbortSignal.timeout(45000) },
    });
    const reply = result.text?.trim();
    if (!reply) throw new Error("Empty provider response");
    return res.json({ success: true, reply });
  } catch (error) {
    const status = error.name === "TimeoutError" ? 504 : 503;
    return res.status(status).json({
      success: false,
      message: "The assistant is temporarily unavailable.",
    });
  }
});` },
      { type: "heading", level: 2, text: "Protect the endpoint" },
      { type: "paragraph", text: "Use same-origin checks for browser mutations, a conservative JSON body limit, and a rate limit keyed by the trusted client address. Never accept arbitrary model names, system instructions, or provider URLs from the browser. If conversation history is accepted, restrict its roles and length and treat it as user-controlled context." },
      { type: "heading", level: 2, text: "Test without spending provider quota" },
      { type: "paragraph", text: "Inject or mock the model call in route tests. Verify successful replies, empty responses, missing configuration, timeouts, provider failures, and cross-origin rejection without contacting the live API. Keep one separately approved smoke test for provider authentication and model availability; do not make real provider calls from every automated test run." },
      { type: "list", items: ["Keep API keys in server-side environment configuration.", "Return stable, non-sensitive errors to clients.", "Use bounded input, output tokens, and request timeouts.", "Mock provider behavior in the automated test suite."] },
    ],
    resources: [{ label: "Gemini API documentation", url: "https://ai.google.dev/gemini-api/docs" }],
  },
  {
    title: "MongoDB Indexes: Optimize Queries You Actually Run",
    slug: "mongodb-indexes-query-shapes",
    category: "Databases",
    excerpt: "Design compound indexes from real query filters and sort order, then confirm the winning plan with explain.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 7,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["MongoDB", "indexes", "query performance"],
    featured: false,
    content: [
      { type: "paragraph", text: "An index is useful when it matches the query shapes an application actually sends. Start with a slow query, identify its equality filters and sort keys, and inspect the execution plan. Adding every conceivable index increases write work and disk usage without guaranteeing a faster request." },
      { type: "heading", level: 2, text: "Match equality, sort, and range" },
      { type: "paragraph", text: "Suppose an endpoint lists a user's published posts newest first. A compound index beginning with userId and status can narrow the range before sorting by publishedAt. The exact order depends on the filter and sort pattern; verify it with representative data." },
      { type: "code", language: "javascript", code: String.raw`db.posts.createIndex({
  userId: 1,
  status: 1,
  publishedAt: -1,
  _id: -1
});

db.posts.find({
  userId: ObjectId("65a000000000000000000001"),
  status: "published"
})
.sort({ publishedAt: -1, _id: -1 })
.limit(20)
.explain("executionStats");` },
      { type: "heading", level: 2, text: "Read the execution statistics" },
      { type: "paragraph", text: "An IXSCAN stage shows that an index was examined, but it does not by itself prove the query is efficient. Compare nReturned with totalKeysExamined and totalDocsExamined, and check whether a blocking SORT stage appears. Test with realistic cardinality: a collection with ten sample rows hides many problems." },
      { type: "heading", level: 2, text: "Account for index costs" },
      { type: "list", items: ["Unique indexes enforce invariants such as a normalized email or slug.", "Compound indexes can support a prefix of their key pattern.", "Indexes consume storage and add work to inserts and updates.", "Use partial indexes when only a subset of records needs indexing."] },
      { type: "paragraph", text: "Treat index changes like code changes: record the query they improve, compare explain output before and after, and include the index in deployment planning. If the dataset is large, build and monitor production indexes deliberately rather than guessing." },
    ],
    resources: [{ label: "MongoDB indexes", url: "https://www.mongodb.com/docs/manual/indexes/" }],
  },
  {
    title: "Relational or Document Database? Model Around Invariants",
    slug: "relational-or-document-database-model-invariants",
    category: "Databases",
    excerpt: "Choose data relationships based on consistency requirements, access patterns, and the cost of changing records—not on trends.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 8,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["database design", "SQL", "MongoDB"],
    featured: false,
    content: [
      { type: "paragraph", text: "Relational and document databases can both power reliable systems. The decision starts with invariants and access patterns: which records must change atomically, which relationships need independent querying, how large can a record become, and what consistency does the user expect?" },
      { type: "heading", level: 2, text: "Normalize independent entities" },
      { type: "paragraph", text: "Users, invoices, and payments usually have separate lifecycles. Keeping them in separate relational tables with foreign keys makes the relationships explicit and enables constraints. A transaction can group the writes that must succeed or fail together." },
      { type: "code", language: "sql", code: String.raw`BEGIN;

INSERT INTO orders (customer_id, status)
VALUES (42, 'pending')
RETURNING id;

INSERT INTO order_items (order_id, product_id, quantity)
VALUES (101, 9, 2);

COMMIT;` },
      { type: "heading", level: 2, text: "Embed data that belongs together" },
      { type: "paragraph", text: "A document database can make a bounded aggregate convenient to read and update as one unit. Embedding a small address snapshot on an order may be useful when the invoice must preserve the address used at purchase time. Embedding an unbounded activity history in the same document is not: growth and contention eventually become a problem." },
      { type: "code", language: "javascript", code: String.raw`const order = {
  customerId: "customer-42",
  shippingAddressAtPurchase: {
    city: "Panipat",
    country: "IN",
  },
  items: [
    { productId: "product-9", quantity: 2 },
  ],
};` },
      { type: "heading", level: 2, text: "Write down the consistency rule" },
      { type: "list", items: ["Use a relational constraint when the database must prevent invalid relationships.", "Embed bounded values that are read and changed with their parent.", "Reference large, independently queried, or unbounded collections.", "Use transactions only when the invariant truly spans multiple writes."] },
      { type: "paragraph", text: "Document the invariant before choosing the schema. Then test concurrency and failure cases, not only the happy path. A migration plan matters too: changing from embedding to references later can be more expensive than choosing a clear boundary at the start." },
    ],
    resources: [{ label: "MongoDB data modeling", url: "https://www.mongodb.com/docs/manual/data-modeling/" }],
  },
  {
    title: "Core Web Vitals: Turn Performance Into a Budget",
    slug: "core-web-vitals-performance-budget",
    category: "Performance",
    excerpt: "Measure LCP, INP, and CLS in real usage, then reduce the work and layout shifts users actually experience.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 7,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["Core Web Vitals", "LCP", "INP", "CLS"],
    featured: false,
    content: [
      { type: "paragraph", text: "A page that feels fast is more than a small bundle. Core Web Vitals describe loading, responsiveness, and visual stability using field data. Use the metrics to find user-visible problems, then inspect the element, task, or layout event causing them instead of optimizing a proxy such as raw request count." },
      { type: "heading", level: 2, text: "Prioritize the largest contentful paint" },
      { type: "paragraph", text: "LCP measures when the largest visible text or image is rendered. Identify the LCP element in browser performance tools, avoid lazy-loading an above-the-fold hero image, serve an appropriately sized image, and keep render-blocking CSS small. Reserve lazy loading for content that starts below the viewport." },
      { type: "code", language: "html", code: String.raw`<img
  src="/images/hero.webp"
  width="1440"
  height="900"
  alt="Developer workspace"
  fetchpriority="high"
  decoding="async"
>` },
      { type: "heading", level: 2, text: "Protect responsiveness and stability" },
      { type: "paragraph", text: "INP reflects how quickly the page responds across interactions. Break up long main-thread tasks, avoid expensive synchronous work in event handlers, and update only the parts of the interface that changed. CLS tracks unexpected movement: include image dimensions, reserve space for embeds, and do not insert banners above content after it has loaded." },
      { type: "heading", level: 2, text: "Set a measurable budget" },
      { type: "list", items: ["Track field data by page type and device class.", "Use a production build and throttled lab runs to reproduce regressions.", "Set image and JavaScript budgets in CI where the project supports it.", "Re-test after third-party scripts or fonts change."] },
      { type: "paragraph", text: "Field and lab data answer different questions. Lab runs help reproduce an issue; field data shows whether real visitors experience it. Fix the highest-impact regression, deploy, and measure again rather than assuming a local score guarantees a better user experience." },
    ],
    resources: [{ label: "Web Vitals", url: "https://web.dev/articles/vitals" }],
  },
  {
    title: "Deploying Node and Express With Readiness Checks",
    slug: "deploy-node-express-readiness-checks",
    category: "Deployment",
    excerpt: "Separate liveness from readiness, validate required configuration, handle shutdown signals, and make deployment failures visible.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 7,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["Node.js", "Express", "deployment"],
    featured: false,
    content: [
      { type: "paragraph", text: "A process that accepts a TCP connection is not necessarily ready to serve traffic. A production Node service should validate required configuration, establish dependencies, expose health checks with clear semantics, and stop accepting new requests before closing database connections." },
      { type: "heading", level: 2, text: "Distinguish liveness from readiness" },
      { type: "paragraph", text: "Liveness asks whether the process should be restarted. Readiness asks whether it can currently serve requests, including whether required dependencies are available. Keep the liveness endpoint cheap and avoid returning secrets or detailed dependency errors from a public health response." },
      { type: "code", language: "javascript", code: String.raw`app.get("/health/live", (_req, res) => {
  res.status(200).json({ status: "alive" });
});

app.get("/health/ready", (_req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  const status = databaseReady ? 200 : 503;

  return res.status(status).json({
    status: databaseReady ? "ready" : "not-ready",
  });
});` },
      { type: "heading", level: 2, text: "Shut down gracefully" },
      { type: "paragraph", text: "On SIGTERM, stop accepting new connections, allow in-flight requests a bounded period to finish, then close dependencies. A deployment platform may force-kill the process after its grace period, so the timeout must be shorter than the platform's configured shutdown window." },
      { type: "code", language: "javascript", code: String.raw`const server = app.listen(PORT);

async function shutdown(signal) {
  console.log('Received shutdown signal:', signal);
  server.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });

  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));` },
      { type: "heading", level: 2, text: "Make configuration and releases repeatable" },
      { type: "list", items: ["Keep credentials in the deployment secret store, never in the image.", "Fail startup when required configuration is missing or malformed.", "Run tests and build checks before promoting a release.", "Use a health check that matches the platform's readiness behavior."] },
      { type: "paragraph", text: "A deployment is successful only when the new process is healthy and can serve real application requests. Keep logs structured and redact credentials, authorization headers, and private request content." },
    ],
    resources: [{ label: "Node.js process signals", url: "https://nodejs.org/api/process.html#signal-events" }],
  },
  {
    title: "Secure Public APIs With Validation and Output Encoding",
    slug: "secure-public-apis-validation-output-encoding",
    category: "Security",
    excerpt: "Use narrow request schemas, same-origin protections for browser mutations, safe database queries, and context-aware output encoding.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 8,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["API security", "XSS", "validation"],
    featured: false,
    content: [
      { type: "paragraph", text: "A public endpoint is exposed to malformed, oversized, repeated, and hostile input. Security comes from layers: validate shape and length, authorize the requested action, constrain database queries, return minimal data, and encode text at the rendering boundary. No single middleware makes an endpoint safe by itself." },
      { type: "heading", level: 2, text: "Accept a narrow request shape" },
      { type: "paragraph", text: "Treat request JSON as unknown. Select fields explicitly, validate type and size, and never pass a client object directly into a database query or update operator. Use parameterized query APIs or schema-based filters so input cannot become query syntax." },
      { type: "code", language: "javascript", code: String.raw`function parseSearchQuery(value) {
  if (typeof value !== "string") {
    throw new TypeError("Search query must be text");
  }

  const query = value.trim();
  if (query.length > 100) {
    throw new RangeError("Search query is too long");
  }

  return query;
}

const query = parseSearchQuery(req.query.q ?? "");
const filter = query
  ? { title: { $regex: escapeRegex(query), $options: "i" } }
  : {};` },
      { type: "heading", level: 2, text: "Encode where data is rendered" },
      { type: "paragraph", text: "HTML escaping is context-specific. Text inserted into an element must be escaped as text; attributes and URLs need their own validation and encoding. In browser code, prefer textContent and DOM APIs over concatenating untrusted strings into innerHTML. If rich text is required, use a maintained allowlist sanitizer and keep its policy small." },
      { type: "heading", level: 2, text: "Protect state-changing browser requests" },
      { type: "list", items: ["Use same-origin checks or CSRF tokens for cookie-authenticated mutations.", "Set body size limits and rate limits for expensive or abuse-prone routes.", "Return generic errors and log safe identifiers, not secrets or full payloads.", "Test invalid JSON, oversized bodies, unauthorized access, and duplicate requests."] },
      { type: "paragraph", text: "Input validation prevents unexpected shapes; it does not replace authorization. A valid user identifier still needs an ownership check, and a safe string still needs encoding in its output context. Keep those controls separate and test each one." },
    ],
    resources: [{ label: "OWASP Input Validation Cheat Sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html" }],
  },
  {
    title: "Stable Pagination for Growing Article Collections",
    slug: "stable-pagination-growing-collections",
    category: "MERN Stack",
    excerpt: "Understand offset pagination trade-offs and build a cursor from a deterministic sort key for feeds that change while users browse.",
    publishedAt,
    updatedAt: publishedAt,
    readTime: 6,
    author,
    image: "/images/arl-solution-transparent.png",
    imageAlt: "ARL.Solution",
    tags: ["pagination", "MongoDB", "API design"],
    featured: false,
    content: [
      { type: "paragraph", text: "Offset pagination is easy to understand and works well for small, stable result sets. As the page number grows, the database must skip more records, and inserts between requests can shift items so a visitor sees duplicates or misses a result. Choose the simplest method that meets the product's scale and consistency needs." },
      { type: "heading", level: 2, text: "Use a deterministic order" },
      { type: "paragraph", text: "A timestamp alone is not a total order: two documents may have the same publishedAt value. Add a unique tie-breaker such as _id, then use both values in the cursor predicate. The index should match the filter and sort." },
      { type: "code", language: "javascript", code: String.raw`const filter = { isPublished: true };

if (cursor) {
  const { publishedAt, id } = decodeCursor(cursor);
  filter.$or = [
    { publishedAt: { $lt: new Date(publishedAt) } },
    {
      publishedAt: new Date(publishedAt),
      _id: { $lt: new mongoose.Types.ObjectId(id) },
    },
  ];
}

const items = await Article.find(filter)
  .sort({ publishedAt: -1, _id: -1 })
  .limit(pageSize + 1)
  .lean();` },
      { type: "heading", level: 2, text: "Validate cursors and page sizes" },
      { type: "paragraph", text: "A cursor is client input even when it is base64 encoded. Decode it defensively, validate the timestamp and identifier, enforce a maximum page size, and reject malformed values with a 400 response. If the cursor contains sensitive or authorization-dependent state, sign it or store it server-side; base64 is encoding, not protection." },
      { type: "heading", level: 2, text: "Choose based on the interface" },
      { type: "list", items: ["Use offset pagination when users need numbered pages and the dataset is modest.", "Use cursor pagination for next/previous feeds with stable ordering.", "Include a unique tie-breaker in every paginated sort.", "Test inserts and deletes between page requests."] },
      { type: "paragraph", text: "Expose a consistent response shape such as items, nextCursor, and hasMore. Keep sorting options allowlisted on the server rather than accepting arbitrary field names from query parameters." },
    ],
    resources: [{ label: "MongoDB sort and index guidance", url: "https://www.mongodb.com/docs/manual/tutorial/sort-results-with-indexes/" }],
  },
];

module.exports = {
  author,
  categories: [...new Set(articles.map((article) => article.category))],
  articles,
};
