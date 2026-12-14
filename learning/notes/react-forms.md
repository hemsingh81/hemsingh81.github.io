---
title: Chapter 10 · Forms and validation
track: React
date: 2026-12-01
summary: The 40-field Drop-creation form lags on every keystroke and its client and server validation disagree. Controlled vs uncontrolled inputs, React 19 form Actions, React Hook Form v7 with field arrays, one Zod 4 schema shared with the server, ProblemDetails mapped back to fields, and accessible errors fix it.
---

## In short

A form is a small database the user edits by hand. Two decisions make or break it: **who holds the keystrokes** (React state or the DOM) and **who owns the rules** (scattered `if`s or one schema). This chapter moves PulseBoard's Drop form to **React Hook Form v7** with **one Zod 4 schema** shared with the server, uses **React 19 form Actions** for small forms, maps **ASP.NET Core ProblemDetails** onto fields, and makes every error reachable by keyboard and screen reader.

## The crisis

**Year 2, late autumn.** Anushka Rathore is preparing the **Festive Capsule**, her biggest Drop yet: 4 sizes in 3 colours (12 variants), three pricing tiers, a waitlist and a schedule. PulseBoard's Drop-creation form has grown to **40 fields**.

On Monday, Aarav Ghosh sticks a note above the PulseBoard desks: *"Festive Capsule. Thursday, 19:30 IST. Do not be late."* By Friday, every word of it will be tested, the clock most of all.

**Tuesday, 14:02.** Anushka's operations lead is typing the description on a tablet, and each letter appears a beat late. Tejas Iyengar (senior React developer) profiles it: every keystroke re-renders the whole `DropForm` (40 inputs, 12 variant rows, the live preview and a `validateEverything()` call). That's 46 ms per keystroke on his laptop, 190 ms with the CPU throttled 4×. The Performance panel's interaction readout says **540 ms**, which counts as "poor" for INP (Interaction to Next Paint; anything over 500 ms is).

**15:10.** Anushka wants the title "उत्सव Capsule". The form says *"Title contains invalid characters"*: someone once wrote `/^[A-Za-z0-9 ]+$/`. The server would have accepted it. They settle for "Festive Capsule".

**16:20.** Submit. The client says valid; the server says `400`. PulseBoard shows a red toast, *"Something went wrong"*, for four seconds. After three more tries the operations lead calls Aarav Ghosh (PulseBoard's product manager). Tejas opens the network tab:

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Variants[7].PriceMinor": ["The minimum price is ₹49.00."],
    "Variants[11].Sku": ["SKU may only contain A-Z, 0-9 and hyphens."]
  },
  "traceId": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"
}
```

The server knew exactly what was wrong, field by field. The UI threw it away. By 17:05 they have guessed their way to a save.

**Thursday, 19:30. Launch.** 1.9 million fans are on the Drop page. It says **"Starts in 5 h 30 m"**. The form had sent `"startsAt": "…T19:30"` with no time zone. Sid's API (Siddharth Nair, backend engineer #1) read it as UTC, so the Drop was scheduled for 01:00 the next morning, India time. Ishaan Kapoor (CEO) is on the phone at 19:31. Sid patches the start time in the database at 19:41. Chat is not kind.

**Friday, the post-mortem.**

> **Tejas:** "Two problems. *Speed*: every field is controlled at the root, so one keystroke re-renders everything. *Truth*: we have three rule books. There are the client's hand-written checks, the API's validators, and PayFlex's minimum price, which only Sid knew about. They disagreed in both directions."
>
> **Sid:** "And dates. My API got a wall-clock time with no zone. I guessed UTC. I shouldn't have had to guess."
>
> **Avni Chaturvedi (product designer, accessibility champion):** "And when it failed, the only feedback was a toast that vanished in four seconds. A screen-reader user wouldn't know *which* of 40 fields was wrong."
>
> **You:** "So: let the DOM hold the keystrokes. Put the rules in one schema. Send instants, not wall-clock times. And put every server error on the field it's about."

> **Aha!** Notice that nothing here is a React bug. React did exactly what the code asked: re-render the root on every keystroke. Forms go wrong through **ownership**: who owns the value, who owns the rules, who owns the clock.

## How it works in plain English

### 1. Controlled vs uncontrolled: who owns the value?

**In plain English:** every input's current text has to live somewhere. Either React keeps it in state (controlled), or the browser keeps it in the input itself (uncontrolled) and React asks for it when needed.

**The everyday analogy:** a controlled input is dictating a letter through a translator who approves every word before it's written down. An uncontrolled input is writing the letter yourself and handing it over when it's finished. Where the analogy breaks: one translator is fast; the cost bites when 40 letters share one desk.

A **controlled** input gets its value from React state: every keystroke goes through `onChange`, `setState` and a re-render before the character shows. An **uncontrolled** input keeps its value in the DOM, as browsers always have, and React reads it when needed.

```tsx
// Controlled: React owns the value. Every keystroke is setState and a re-render.
const [title, setTitle] = useState("");
<input value={title} onChange={(e) => setTitle(e.target.value)} />;

// Uncontrolled: the DOM owns the value. React reads it later, e.g. new FormData(form).get("title").
<input name="title" defaultValue="" />;
```

Controlled inputs suit UI that reacts to **every keystroke**: counters, masks, live search. Uncontrolled inputs suit values you only need **on blur or submit**, which is most fields in most forms.

> **Watch out!** Switching an input from uncontrolled to controlled (a `value` that starts `undefined` and later becomes a string) triggers React's "changing an uncontrolled input to be controlled" warning. Pick one mode per input and give controlled inputs a defined starting value, such as `""`.

> **Boundary check:** "uncontrolled" doesn't mean "unknown". React Hook Form and `FormData` read the value whenever you ask. What you give up is reacting to every keystroke for free: a character counter or an input mask still needs a controlled input, or a small subscribed component.

**Edge cases and exceptions:**

- **`defaultValue` applies only on the first render.** Changing it later doesn't touch the input. To load a saved draft, call RHF's `reset(draft)` or remount with a new `key`.
- **File inputs are always uncontrolled.** Their value is read-only for security, so read `files` in the change handler.

### 2. What "controlled everything" costs

**In plain English:** when the whole form's state lives at the top, every keystroke makes React redraw the whole form, even the 39 fields you didn't touch.

**The everyday analogy:** a restaurant that reprints the entire menu every time one dish's price changes. Each reprint is quick; reprinting 40 pages for every edit isn't.

```mermaid
flowchart TB
  subgraph Controlled["Controlled everything"]
    K1["Keystroke"] --> S1["onChange calls setState<br/>at the form root"]
    S1 --> R1["Re-render DropForm<br/>40 fields, 12 variants, preview"]
    R1 --> C1["Reconcile and commit"]
  end
  subgraph Uncontrolled["Uncontrolled with subscriptions"]
    K2["Keystroke"] --> D2["Browser updates the input<br/>the DOM owns the value"]
    D2 --> H2["React Hook Form notes it<br/>through the registered ref"]
    H2 --> R2["Only components subscribed<br/>to that field re-render"]
  end
```

Do the maths: about 5 keystrokes a second at 190 ms each keeps the tablet's main thread almost permanently busy, so characters land late. The **React Compiler** ([Chapter 11](#react-performance)) would skip children whose props didn't change, which helps, but the root and the whole-form validation still re-run. Moving keystrokes out of React's render path removes the work instead of memoising it.

> **Boundary check:** this cost grows with form size and device speed. A five-field login form controlled at the root is perfectly fine; measure before you migrate anything.

### 3. The platform already has a form engine

**In plain English:** browsers already know how to collect, check and submit a form. Good React form tools lean on that instead of rebuilding it.

Browsers have shipped forms for 30 years: `name` attributes, `<label>`, `required`, `type="email"`, submit-on-Enter, autofill, password managers, and `FormData`, which collects every named field in one call. Modern React form tools build *on* this instead of replacing it. **React 19 Actions** use `FormData` directly. **React Hook Form** keeps inputs uncontrolled and reads them through refs.

### 4. React 19 form Actions

**In plain English:** a form Action is "the function to call when this form is submitted". React calls it with the form's data and tracks whether it's still running, so you don't write `isLoading` by hand.

**The everyday analogy:** a post-office counter. You hand over the envelope (`FormData`), the clerk shows a "processing" sign (`isPending`), and you get a receipt back (the returned state). Where the analogy breaks: when the clerk is done, React clears the counter, wiping the form's fields, whatever the receipt says.

React 19 lets you pass a **function** to a form's `action`. Submitting calls it with the form's `FormData` inside a **transition** (an update React keeps the UI responsive around), and React tracks the pending state.

```tsx
function QuickNote() {
  async function save(formData: FormData) {
    await saveNote(String(formData.get("note") ?? ""));
  }
  return (
    <form action={save}>
      <textarea name="note" />
      <SaveButton /> {/* reads the pending state with useFormStatus */}
    </form>
  );
}
```

Two hooks complete the picture:

- **`useActionState(action, initialState)`** returns `[state, formAction, isPending]`. Your action receives `(previousState, formData)` and **returns the next state**: field errors, a message, the submitted values. Submissions queue in order.
- **`useFormStatus()`** (from `react-dom`) tells a component *inside* a `<form>` whether it's submitting: `{ pending, data, method, action }`. Called in the component that *renders* the `<form>`, it always says "not pending".

```mermaid
sequenceDiagram
  participant U as User
  participant F as Form element
  participant R as React
  participant A as inviteAction
  U->>F: presses Send invite
  F->>R: submit with FormData
  R->>R: start a transition, isPending true
  R->>A: call with previous state and FormData
  A-->>R: return the next state
  R->>R: commit the new state, isPending false
  R->>F: reset uncontrolled fields to their defaultValue
```

> **Watch out!** After the action finishes, React **resets** the form's uncontrolled fields, even when your state says "invalid email". Return the submitted values in the state and render them as `defaultValue`, so the reset restores them (see `InviteTeammateForm` below). `react-dom` also exports `requestFormReset` for manual control; check react.dev.

Errors **thrown** in an action go to the nearest error boundary. Validation failures are expected, so **return** them as state; only throw for genuine crashes.

> **Boundary check:** Actions give you pending state, ordering and reset, not per-field validation, field arrays or dirty tracking. For a three-field invite form that's plenty. For PulseBoard's 40 fields, you'd be rebuilding React Hook Form by hand.

**Edge cases and exceptions:**

- **The first argument is the previous state.** With `useActionState`, an action written as `(formData) => ...` receives the state, so `formData.get` fails. Use `(previous, formData)`.

### 5. Progressive enhancement with Server Functions

**In plain English:** the same form works before JavaScript arrives, because the browser can post it to the server on its own.

**The everyday analogy:** a shop door with a handle *and* an automatic sensor. If the sensor isn't working yet (JavaScript still loading), you can still push the door.

With Server Functions (Next.js, [Chapter 12](#react-server-components)), the action can be a `"use server"` function, and the `<form>` works **before JavaScript loads**: the browser posts it and the server runs the action. Once hydrated, it upgrades to a client-side submission. `useActionState` takes an optional permalink argument for this (check react.dev). PulseBoard is a Vite SPA, so its actions run in the browser; PulseStream Web's Follow and checkout forms get the full treatment in Chapter 12.

> **Watch out!** A Server Function is a **public HTTP endpoint**. Validate its input with the same schema and check authorisation inside it, every time ([Chapter 15](#react-security)).

### 6. React Hook Form: refs plus subscriptions

**In plain English:** React Hook Form lets the browser hold the typing and tells React to redraw only the bits of the screen that asked about a particular field.

**The everyday analogy:** a newspaper with subscriptions. The sports fan gets the sports page, not the whole paper reprinted every time a score changes. Where the analogy breaks: a subscription in RHF is created by *reading* a value during render, so a careless read at the top subscribes the whole form.

**React Hook Form v7** (v8 is in beta) is built on two ideas:

1. **Inputs stay uncontrolled.** `register("title")` returns `{ name, ref, onChange, onBlur }`; spread it onto an `<input>` and the library tracks the element through its ref. Typing doesn't touch React state.
2. **You re-render only for what you read.** `formState` is a Proxy: reading `formState.errors` during render *subscribes* that component to errors and nothing else. `useWatch` and `useFormState` do the same in a **child**, so only that child re-renders.

**Validation modes** decide *when* rules run:

| `mode` | First validation | Good for |
|---|---|---|
| `onSubmit` (default) | On submit; then live while fixing (`reValidateMode: "onChange"`) | Short forms |
| `onTouched` | When a field loses focus for the first time, then on every change | Long forms: no shouting while typing, instant feedback while fixing |
| `onBlur` | On every blur | Fields with expensive checks |
| `onChange` | On every keystroke | Rarely: the most renders and the most shouting |

With a **resolver** (`zodResolver(schema)`), every validation runs your Zod schema and RHF puts each issue on its field by path. Keep *all* rules in the schema rather than mixing in register-level rules.

> **Production war story:** Mihir Agarwal (junior React developer) added a live preview card with `const values = watch()` at the top of `DropForm`. That subscribes the **whole form** to every keystroke, and the 46 ms renders came straight back. The fix moves the subscription into the component that needs it:

```tsx
function DropPreview({ control }: { control: DropFormApi["control"] }) {
  const [title, variants] = useWatch({ control, name: ["title", "variants"] }); // only this re-renders
  return <p className="drop-preview">{title || "Untitled Drop"} · {variants.length} variants</p>;
}
```

Rule of thumb: `getValues()` in event handlers (no subscription), `useWatch` in a leaf component, and `watch()` at the root only when the root truly depends on the value.

**A real-life worked example: one keystroke in the description.** Tejas profiles it after the rewrite:

| | Controlled at the root | RHF, `mode: "onTouched"` |
|---|---|---|
| Components re-rendered | `DropForm`, 40 inputs, 12 variant rows, preview | None: the preview watches title and variants, not the description |
| Whole-form validation | Every keystroke | Only after the field is touched, then on change |
| Time on the throttled tablet | 190 ms | A few ms (illustrative) |

**Edge cases and exceptions:**

- **`formState` subscribes only when read during render.** Reading `formState.isDirty` for the first time inside a click handler gives a stale answer. Destructure what you need in the component body.

> **Mini-challenge:** Mihir adds a "characters left" counter for the description and writes `const description = form.watch("description")` in `DropForm`. Typing in the description feels slow again. What did he subscribe, and where should the counter live?

<details><summary>Answer</summary>

`watch("description")` at the root re-renders `DropForm` (and everything it renders) on every description keystroke. Move the counter into a small `DescriptionCounter` that calls `useWatch({ control, name: "description" })`; only it re-renders.

</details>

### 7. `register` vs `Controller`

**In plain English:** `register` is for inputs that behave like the browser's own; `Controller` is an adapter for anything that doesn't.

**The everyday analogy:** a travel plug adapter. UK plugs go straight into UK sockets (`register`); a European plug needs an adapter in between (`Controller`).

`register` suits anything that behaves like a native input (`<input>`, `<select>`, `<textarea>`). **`Controller`** (or `useController`) is for inputs that don't: date pickers, rich text editors, UI-library selects, and PulseBoard's price input, which shows "1,499.00" but stores the integer `149900` (paise). Its render function gets `field` (`value`, `onChange`, `onBlur`, `name`, `ref`) and `fieldState` (`error`, `invalid`), and only that field re-renders when its value changes.

Pass `field.ref` to the real focusable element so the field can be focused. In React 19, `ref` is a normal prop ([Chapter 4](#react-refs)), so no `forwardRef`. UI libraries such as React Aria or Radix-based components ([Chapter 13](#react-a11y-design-system)) plug in the same way.

**Edge cases and exceptions:**

- **`field.value` may be `undefined`** if there's no default value, which flips the inner input from uncontrolled to controlled. Give every `Controller` field a default (the code uses `Number.NaN` for a blank price).

### 8. Field arrays: `useFieldArray`

**In plain English:** a field array is a repeating group of fields, like one row per variant, that the user can add, remove and reorder.

**The everyday analogy:** a seating plan with name cards. If cards are tied to seat numbers instead of guests, removing one guest makes everyone shuffle up, but the dinners stay where they were.

Variants are a **list of objects** the user can add to, remove from and reorder. `useFieldArray({ control, name: "variants" })` returns `fields` plus `append`, `remove`, `insert`, `move`, `swap`, `update` and `replace`. Two rules:

- **Use `field.id` as the key**, never the index. Remove row 3 of 12 with index keys and rows 4 to 12 inherit the wrong DOM inputs: the same bug as `key={index}` in [Chapter 1](#react-how-it-works).
- **Field arrays hold objects**, not bare strings. For a list of tags, use `{ value: string }[]`.

Register nested fields with template-literal paths, ``register(`variants.${index}.sku`)``, and TypeScript checks them against your form type.

**A real-life worked example: removing variant 3 of 12.** With `key={index}`, React keeps DOM input 3 and drops input 12. Input 3 still holds the deleted row's text, "FC-BLK-M", while RHF's values say row 3 is now "FC-BLK-L". The screen and the data disagree until something re-renders the field. With `key={field.id}`, React removes the right DOM row, and every input stays with its data.

**Edge cases and exceptions:**

- **`append` a complete object.** Missing fields start `undefined`, which causes uncontrolled-to-controlled warnings and odd validation. The code spreads `EMPTY_VARIANT`.

### 9. Dependent fields and async validation

**In plain English:** some fields depend on others (show the waitlist size only for waitlist Drops), and some checks need the server (is this link free?). Both should cost as little as possible while the user types.

**The everyday analogy:** a booking form that asks about a high chair only once you say "with a child", and a host who checks a table is free while you browse but only confirms it when you book.

**Dependent fields.** The waitlist-size field exists only when "Who can buy" is "Waitlist": a small `AccessFields` component reads `access.kind` with `useWatch`, so only it re-renders. Cross-field rules (end after start) live in the schema; to re-check field B when A changes, call `trigger("B")` in A's handler (`register` also has a `deps` option).

**Async validation** (is this link taken?) should be debounced, cancellable and treated as a **courtesy**: the database's unique index decides on submit.

```tsx
// Shape: a debounced availability check with useWatch, AbortController and setError.
function SlugAvailability({ form }: { form: DropFormApi }) {
  const slug = useWatch({ control: form.control, name: "slug" });
  useEffect(() => {
    const candidate = slug.trim().toLowerCase();
    if (!slugSchema.safeParse(candidate).success) return; // format errors come from the schema
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/drops/slug-availability?slug=${encodeURIComponent(candidate)}`, { signal: controller.signal });
        const { available } = z.object({ available: z.boolean() }).parse(await res.json());
        if (!available) form.setError("slug", { type: "taken", message: `"${candidate}" is taken. Try another link.` });
        else if (form.getFieldState("slug").error?.type === "taken") form.clearErrors("slug");
      } catch {
        // Aborted or offline: fine. The API decides on submit.
      }
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [slug, form]);
  return null;
}
```

Keep network checks **out of the Zod schema**. A resolver re-runs the whole schema on every revalidation, so an async refinement in it would hit your API on every keystroke after the first submit.

> **Boundary check:** the availability check is advice, not a reservation. Between "available" and Create, someone else can take the link; the database's unique index decides, and its error comes back through section 11.

**Edge cases and exceptions:**

- **`setError` doesn't stick.** RHF clears a manual error the next time the field passes the resolver's validation, so "taken" vanishes on the next keystroke until the debounced check sets it again. That's acceptable here because the server is the authority.

### 10. Zod 4: one schema, two types, every side

**Zod 4** (currently 4.6) describes data's *shape and rules* once, and gives you runtime validation, TypeScript types and error messages from that one description.

**In plain English:** a schema is one written description of what valid data looks like. From it you get the checks, the TypeScript types and the error messages, so they can't drift apart.

**The everyday analogy:** a building code. The architect, the builder and the inspector all work from the same book, so nobody argues about stair heights at handover. Where the analogy breaks: a building code is one book; PulseStream's C# API can't read a TypeScript schema, so it shares the test fixtures instead.

**Input vs output types.** Schemas can transform (`.trim()`, `.toLowerCase()`), so there are two types: `z.input<typeof dropSchema>` is what the form holds, and `z.output` (same as `z.infer`) is what parsing returns. React Hook Form takes both, `useForm<DropInput, unknown, Drop>`, and `handleSubmit` receives the **parsed, trimmed** output. Use a recent `@hookform/resolvers` (v5 or later) for Zod 4; check its docs.

**Refinements** add cross-field rules: `.refine(fn, { error, path })`, or `.superRefine` for several issues (still supported; `.check()` is Zod 4's newer low-level API). Put the `path` on the field the user must fix.

> **Watch out!** By default, a refinement on an object only runs **once the object's own fields are valid**, because Zod checks types before calling your function. So PulseBoard's "minimum price for this currency" rule appears only after everything else passes, which is surprising in a multi-step wizard. Zod 4's `when` option can run a refinement earlier; check the docs.

**Coercion traps.** HTML inputs produce strings, and the converters have sharp edges:

| Input | Tempting | What happens | Instead |
|---|---|---|---|
| Blank number field | `z.coerce.number()` | `Number("")` is `0`, which passes `min(0)` | `valueAsNumber: true` (blank becomes `NaN`) with `z.number({ error: "Enter the stock" })` |
| `"false"` from a select | `z.coerce.boolean()` | `Boolean("false")` is `true` | `z.enum(["true", "false"])` with a transform, or `z.stringbool()` |
| `datetime-local` value | Send it as-is | `"…T19:30"` has no zone; the server guesses | Convert to an instant in the browser; validate with `z.iso.datetime()` |
| Money | Floats like `14.99` | Rounding errors | Integer **minor units** (paise, cents); `Intl.NumberFormat` for display |

In Zod 4, `z.coerce.number()` also has an input type of `unknown`, which makes form typing awkward: convert at the input and keep the schema strict.

**Error messages and i18n.** Every check takes a message, as a string or as `{ error: "..." }` (Zod 4's unified error parameter; `message` still works but is deprecated). For the global launch ([Chapter 13](#react-a11y-design-system)), either load a built-in Zod locale with `z.config(...)` (check the docs for the list) or make messages **translation keys** (`"drop.title.tooShort"`) and translate them in the UI. PulseStream uses keys, so all product copy lives in one translation system.

**Keep out of the shared schema** anything that needs "now" (client clocks drift), the database ("this link is unique") or permissions ("may sell in Japan"). The server checks those, and they come back as errors: that's section 11.

**Sharing the schema.** It lives in a small package, `@pulse/contracts`. PulseBoard's form validates with it, and Parth Desai (full-stack TypeScript developer) validates with the *same import* in the BFF and later in Server Functions. Sid's API is ASP.NET Core, though, and C# can't import a TypeScript schema. So the team shares **tests**: a file of valid and invalid Drops that both the Zod suite and the API's integration tests run in CI. Change a rule on one side and the other side's build goes red. Zod 4's `z.toJSONSchema()` can also export the schema for docs or code generation.

```mermaid
flowchart LR
  subgraph Contracts["Shared TypeScript package"]
    Z["dropSchema<br/>Zod 4"]
  end
  Z --> PB["PulseBoard form<br/>zodResolver"]
  Z --> BFF["BFF or Server Function<br/>safeParse again"]
  Z --> FX["Contract fixtures<br/>valid and invalid Drops"]
  FX --> CI1["Vitest in PulseBoard CI"]
  FX --> CI2["Integration tests in<br/>the ASP.NET Core API CI"]
  BFF --> API["ASP.NET Core API<br/>final authority"]
  API -.->|"400 ValidationProblemDetails"| PB
```

> **Aha!** Client validation is **user experience**: fast, friendly, before the round trip. Server validation is **truth**: it protects your data from every client, including curl. You need both, and they must agree, which is why one schema plus shared fixtures beats two hand-written rule books.

**A real-life worked example: "उत्सव Capsule".** The old client check was `/^[A-Za-z0-9 ]+$/`, so Devanagari failed. The shared schema has no character regex on titles, just `.trim().min(3).max(80)`, and the same rule sits in the fixture file: `{ "title": "उत्सव Capsule", "valid": true }`.

> **Boundary check:** one schema guarantees the *rules* agree, not the *environment*. Rules that need the clock, the database or permissions can't be shared, and the C# side agrees with Zod only as far as the fixtures cover.

**Edge cases and exceptions:**

- **`.max(80)` counts UTF-16 code units**, not what readers see as characters. An emoji counts as 2, and the conjunct "त्स" counts as 3. C#'s `string.Length` counts the same way, so client and server agree, but a title can feel "full" early.

> **Mini-challenge:** Mihir adds a "Show stock publicly?" select with options `"true"` and `"false"`, validated with `z.coerce.boolean()`. Anushka chooses "false". What do buyers see?

<details><summary>Answer</summary>

The stock count. `Boolean("false")` is `true`, because any non-empty string is truthy. Use `z.stringbool()` (which understands "true" and "false"), or `z.enum(["true", "false"])` with a transform, as the coercion table says.

</details>

### 11. Mapping server errors back to fields

**In plain English:** the server is the final judge, and it says exactly which field is wrong. Your job is to put each of its messages next to the right field instead of a vague toast.

**The everyday analogy:** a marked exam paper. A teacher who writes "see question 8" beside the margin is useful; one who writes "some answers are wrong" on the cover is not. The 16:20 toast was the cover note.

An ASP.NET Core API with `[ApiController]` rejects bad input with **`ValidationProblemDetails`**, the RFC 9457 Problem Details format: `title`, `status`, `traceId` and `errors` mapping keys to messages (Minimal APIs: `Results.ValidationProblem`). Keys may look like `Variants[7].PriceMinor` or `$.variants[7].priceMinor`, depending on configuration; React Hook Form wants `variants.7.priceMinor`.

```mermaid
flowchart LR
  P["400 response<br/>key Variants 7 PriceMinor"] --> N["Normalise the key<br/>to variants.7.priceMinor"]
  N --> K["Known field?"]
  K -->|"yes"| SE["setError on that field"]
  K -->|"no"| RE["setError on root.server<br/>with the traceId"]
  SE --> SUM["Error summary lists it<br/>and takes focus"]
  RE --> SUM
```

`setError(name, { type: "server", message })` shows a message exactly as if the schema had found it. Errors under `root.*` belong to no field and last until the next submit; include the `traceId` so support can find the request ([Chapter 8](#react-server-state)).

**A real-life worked example: Tuesday's 400, replayed.** The same response from the crisis now lands like this:

| Server key | Field path | Where Anushka's team sees it |
|---|---|---|
| `Variants[7].PriceMinor` | `variants.7.priceMinor` | Under **Variant 8**'s price: "The minimum price is ₹49.00." |
| `Variants[11].Sku` | `variants.11.sku` | Under **Variant 12**'s SKU |

The error summary says "There are 2 problems with this Drop" and takes focus; each item links to its field. Index 7 is "Variant 8" because the UI counts from 1.

**Edge cases and exceptions:**

- **Errors for a step you're not on.** In the wizard (section 14), an error on `title` while the user is on the schedule step must switch steps before focusing, or the summary link points at nothing.

### 12. Accessible forms

**In plain English:** an accessible form tells everyone, including people using a keyboard or a screen reader, what each field is, what went wrong and where.

**The everyday analogy:** airport signage. Gate numbers, arrows and announcements work for people who can't see the screen or can't hear the tannoy, because the information comes in more than one way.

Avni's checklist, which is also roughly what WCAG 2.2 asks for in 1.3.1, 3.3.1, 3.3.2, 3.3.3 and 4.1.3:

- **Every input has a visible `<label>`** linked by `htmlFor` and `id`. A placeholder is not a label.
- **Errors are text next to the field**, linked with `aria-describedby` (hints too), and the field gets `aria-invalid="true"`. Never colour alone.
- **On a failed submit, focus an error summary** at the top: a heading ("There are 3 problems with this Drop") and one link per error that focuses the field. It's the GOV.UK Design System pattern, tested with real users. For short forms, focusing the **first invalid field** works too (RHF's default `shouldFocusError`). Choose one; two focus moves fight.
- **Group related inputs** with `<fieldset>` and `<legend>`: each variant row, and the "Who can buy" radios.
- **Don't disable submit** to signal "invalid": users can't discover why. Disabling *while submitting* is fine.
- **Announce outcomes** with a live region: `role="status"` for "Invite sent", `role="alert"` only for urgent failures.
- **Use `noValidate`** when you show your own messages, but keep `type="email"`, `inputMode` and `autoComplete` for mobile keyboards and autofill.
- **WCAG 2.2's Redundant Entry rule (3.3.7)** means a multi-step form mustn't make people type the same information twice.

**A real-life worked example: the 16:20 failure, heard.** Before: a screen-reader user presses Create, hears nothing useful, and the toast is gone in four seconds. After: focus moves to the summary, which announces "There are 2 problems with this Drop", then a link list; activating the first moves focus to Variant 8's price, which announces its label, that it's invalid and the message (wording varies by screen reader).

> **Boundary check:** the checklist covers the most common WCAG form criteria; it doesn't prove the form is usable. Run one keyboard-only pass and one screen-reader pass on every big form ([Chapter 13](#react-a11y-design-system)).

### 13. File uploads with progress

**In plain English:** big files skip your API. The API hands out a one-time, short-lived permission to write one file, and the browser sends the file straight to storage.

**The everyday analogy:** a hotel giving a courier a key card that opens one room for ten minutes, instead of carrying every parcel through reception. Where the analogy breaks: anyone holding that card in those minutes can use it, which is why it's short-lived and limited to one blob.

The Drop's cover image is uploaded straight to Azure Blob Storage, not through Sid's API. The API hands out a short-lived, write-only **SAS URL** for one blob, the browser `PUT`s the file there, and the form stores the resulting public URL. Here's the round trip, with the API only handing out the slot:

```mermaid
sequenceDiagram
  participant U as Creator
  participant F as CoverImageField
  participant A as API
  participant B as Blob Storage
  U->>F: picks an image file
  F->>A: POST /api/uploads/cover
  A-->>F: uploadUrl, a short-lived write-only SAS URL, and publicUrl
  F->>B: PUT the file with XMLHttpRequest
  loop while bytes are sent
    F->>U: xhr.upload.onprogress moves the progress bar
  end
  alt upload succeeds
    B-->>F: 2xx response
    F->>F: setValue coverImageUrl to publicUrl
  else network or HTTP error
    F->>F: setError coverImageUrl, try again
  end
  Note over A,B: the server re-checks type and size after upload
```

`fetch` has no upload-progress event, so the classic `XMLHttpRequest` does this job:

```ts
export function uploadWithProgress(file: File, sasUrl: string, onProgress: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", sasUrl);
    xhr.setRequestHeader("x-ms-blob-type", "BlockBlob"); // required by Blob Storage's Put Blob
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload failed: ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(file);
  });
}
```

The field that `DropForm` renders puts the resulting URL into the form with `setValue`:

```tsx
// src/features/drops/CoverImageField.tsx
export function CoverImageField({ form }: { form: DropFormApi }) {
  const [progress, setProgress] = useState<number | null>(null);
  const id = fieldId("coverImageUrl");
  const error = form.getFieldState("coverImageUrl", form.formState).error?.message;

  async function upload(file: File) {
    setProgress(0);
    try {
      const slot = await requestCoverSlot(file); // POST /api/uploads/cover returns { uploadUrl, publicUrl }
      await uploadWithProgress(file, slot.uploadUrl, setProgress);
      form.setValue("coverImageUrl", slot.publicUrl, { shouldDirty: true, shouldValidate: true });
    } catch {
      form.setError("coverImageUrl", { type: "upload", message: "The upload failed. Check your connection and try again." });
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="field">
      <label htmlFor={id}>Cover image</label>
      {error && <p id={`${id}-error`} className="error">{error}</p>}
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      {progress !== null && <progress max={1} value={progress} aria-label="Uploading cover image" />}
    </div>
  );
}
```

The storage account needs a CORS rule for PulseBoard's origin, and the server re-checks type and size after upload: `accept` is a hint, not a guard. For very large files, the Azure Storage SDK's block uploads add retries.

> **Boundary check:** a write-only SAS limits what a leaked URL can do; it doesn't check the file. Type, size and content are verified after upload, and the form only trusts the `publicUrl` it got from the API.

**Edge cases and exceptions:**

- **Picking a second file mid-upload** starts a second request, and the slower one wins. Keep the current `XMLHttpRequest` and call `abort()` on it before starting another.

### 14. Multi-step wizards

**In plain English:** a wizard splits one long form into steps, but it's still one form with one set of values.

**The everyday analogy:** airline check-in: passport, then seat, then bags. It's one booking; each screen checks its own part before letting you on.

Forty fields fit better in three steps. Keep **one `useForm`** for the whole wizard (unmounted steps keep their values, since `shouldUnregister` defaults to `false`) and validate only the current step before moving on:

```ts
const STEP_FIELDS = {
  details: ["title", "slug", "description", "coverImageUrl"],
  variants: ["currency", "variants"],
  schedule: ["schedule", "access"],
} as const satisfies Record<string, readonly FieldPath<DropInput>[]>;

const ok = await form.trigger([...STEP_FIELDS[step]], { shouldFocus: true });
if (ok) goTo(nextStep);
```

Put the step in the URL (`?step=variants`, [Chapter 9](#react-routing)) so Back and refresh work, save drafts to the server, and remember that whole-object refinements won't fire until the last step.

**Edge cases and exceptions:**

- **`trigger("variants")` validates the whole array**, so one bad row blocks the step. Say which row in the step's message.

### 15. Dirty tracking and unsaved changes

**In plain English:** dirty tracking compares what's on screen with what was loaded, so you can warn before unsaved work is lost.

**The everyday analogy:** the dot a text editor puts on the close button when the file has unsaved changes.

`formState.isDirty` is `true` when any value differs from `defaultValues` (so **every** field needs one); `dirtyFields` says which. Use it to warn before work is lost:

```tsx
// Shape only — check the React Router v8 docs for useBlocker.
export function useUnsavedChangesPrompt(when: boolean) {
  useEffect(() => {
    if (!when) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault(); // closing the tab or reloading
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [when]);
  // In-app navigation: when blocker.state is "blocked", show a dialog, then blocker.proceed() or blocker.reset().
  return useBlocker(({ currentLocation, nextLocation }) => when && currentLocation.pathname !== nextLocation.pathname);
}
```

Browsers show their own generic "leave site?" text. After saving, call `reset(savedValues)` *before* navigating, so the blocker lets you go.

**Edge cases and exceptions:**

- **`beforeunload` is unreliable on mobile**, where tabs are often discarded without it (MDN says so). Save drafts to the server as well as warning.

## Trade-offs and anti-patterns

| Concept | Why | Use when | Don't use when | Pros | Cons |
|---|---|---|---|---|---|
| **Controlled inputs** | React owns every keystroke | Masks, counters, live search, values derived elsewhere | Every field of a 40-field form | Simple mental model; the value is always in state | Re-render per keystroke; cost grows with form size |
| **`<form action>` and `useActionState`** | Platform forms with React-managed pending state | Small forms; Server Functions; progressive enhancement | Big client-only forms with field arrays and live validation | No library; works before hydration with Server Functions | Auto-reset surprises; you write validation plumbing yourself |
| **React Hook Form** | Uncontrolled inputs with subscriptions | Large, dynamic, client-heavy forms | A two-field form (plain Actions are enough) | Few re-renders, field arrays, resolvers, dirty tracking | Its own API to learn; `Controller` for custom inputs |
| **One shared Zod schema** | One rule book for every TypeScript side | Any form whose server speaks TypeScript or shares fixtures | Rules that need "now", the database or permissions | Types and rules can't drift; parsed, trimmed output | Cross-field refinements run last; non-TypeScript servers need fixtures |

### Choosing a form approach

| | Plain Actions (`<form action>`, `useActionState`, `useFormStatus`) | React Hook Form v7 | TanStack Form |
|---|---|---|---|
| **Value ownership** | The DOM; read once as `FormData` | The DOM through refs, plus subscriptions | Its own store with fine-grained subscriptions |
| **Validation** | Your code in the action (Zod `safeParse`) | Resolvers (Zod), modes, `setError` | Field and form validators; Standard Schema support |
| **Field arrays** | Manual (`name="variants.0.sku"` conventions) | `useFieldArray` | Array fields built in |
| **Works before hydration** | Yes, with Server Functions | No (client-side) | Check its docs for framework integrations |
| **Maturity** | React core since 19.0 | Mature; v8 in beta | Has a v1 release; check its docs for current status |

> **Legacy vs modern:** Class-component forms kept every field in `this.state` via `this.setState({ [e.target.name]: e.target.value })`: controlled everything. Formik made that pleasant but still controlled at the root; Redux Form sent every keystroke through the Redux store, a well-known performance trap. Angular's Reactive Forms keep the model *outside* rendering, close to React Hook Form's idea. Vue's `v-model` and Svelte's `bind:value` look controlled, but fine-grained reactivity makes keystrokes cheap.

### Common mistakes

1. Every field controlled at the root of a big form.
2. `watch()` at the root to feed one small preview. Use `useWatch` in the preview.
3. Index keys in field arrays.
4. Client rules hand-copied from the server, then drifting.
5. `z.coerce.number()` on optional numeric inputs: blank becomes 0.
6. Sending wall-clock times without a zone.
7. A toast for validation errors. Errors belong on fields, plus a summary.
8. Disabling submit until the form is valid. Users can't find out why.
9. Async checks inside the resolver schema, re-run on every keystroke.

### How to choose

> **The rule:** Small form, or one that must work before JavaScript loads? Use `<form action>` with `useActionState`. Big, dynamic, client-heavy form? Use React Hook Form with `zodResolver`, `useFieldArray` and `Controller` only where needed. Either way, write the rules **once** in Zod, re-validate on the server, map server errors onto fields, and send instants and minor units, never wall-clock strings and floats.

## The production code

PulseBoard's Drop editor (trimmed to the fields that teach something; the real one has 40) and a small Actions form. The stack is React 19.3, React Hook Form v7, `@hookform/resolvers` with `zodResolver`, Zod 4 and Vite. Components are plain typed functions with named exports; there's no `React.FC`, `forwardRef` or `defaultProps`.

**`packages/contracts/src/money.ts`**

```ts
export const CURRENCIES = ["INR", "USD", "EUR", "JPY"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Digits after the decimal point (2 for INR, 0 for JPY), from the platform rather than a hand-kept table. */
export function fractionDigits(currency: Currency): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function formatMoney(minor: number, currency: Currency, locale = "en-IN"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 10 ** fractionDigits(currency));
}

/** "1,499.5" in INR becomes 149950. Blank or malformed becomes NaN, which the schema reports. Assumes "." decimals. */
export function parseMoney(text: string, currency: Currency): number {
  const digits = fractionDigits(currency);
  const cleaned = text.replace(/[^\d.]/g, "");
  const parts = cleaned.split(".");
  const [whole = "", fraction = ""] = parts;
  if (!/\d/.test(cleaned) || parts.length > 2 || fraction.length > digits) return Number.NaN;
  return Number(whole || "0") * 10 ** digits + Number(fraction.padEnd(digits, "0") || "0");
}
```

**`packages/contracts/src/drop.ts`**: the one schema, shared by PulseBoard, the BFF and the contract tests.

```ts
import { z } from "zod";
import { CURRENCIES, formatMoney, type Currency } from "./money";

/** PayFlex's minimum charge per item, in minor units. The API enforces the same table. */
export const MIN_PRICE_MINOR: Record<Currency, number> = { INR: 4_900, USD: 100, EUR: 100, JPY: 100 };

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(60, "Keep the link under 60 characters")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens");

const variantSchema = z
  .object({
    sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{2,23}$/, "SKU: 3 to 24 capital letters, digits or hyphens"),
    label: z.string().trim().min(1, "Name this variant, for example Black / M").max(40, "Keep it under 40 characters"),
    priceMinor: z.number({ error: "Enter a price" }).int().min(1, "Enter a price"),
    stock: z.number({ error: "Enter the stock" }).int().min(1, "Stock must be at least 1").max(100_000, "Stock is capped at 100,000"),
    maxPerOrder: z.number({ error: "Enter a limit" }).int().min(1, "At least 1").max(10, "At most 10 per order"),
  })
  .refine((v) => v.maxPerOrder <= v.stock, { error: "Can't be more than the stock", path: ["maxPerOrder"] });

// An instant in UTC ("...Z"), never a wall-clock string the server has to guess about.
const instant = (error: string) => z.iso.datetime({ error });

const scheduleSchema = z
  .object({
    startsAt: instant("Pick a start date and time"),
    endsAt: instant("Pick an end date and time"),
    timeZone: z.string().min(1), // IANA zone: for showing times to buyers, never for comparing them
  })
  .refine((s) => Date.parse(s.endsAt) > Date.parse(s.startsAt), { error: "The Drop must end after it starts", path: ["endsAt"] })
  .refine((s) => Date.parse(s.endsAt) - Date.parse(s.startsAt) <= 72 * 3_600_000, { error: "A Drop can run for 72 hours at most", path: ["endsAt"] });

const accessSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("open") }),
  z.object({ kind: z.literal("waitlist"), waitlistCap: z.number({ error: "Enter a waitlist size" }).int().min(10, "At least 10").max(1_000_000) }),
  z.object({ kind: z.literal("raffle"), entriesCloseAt: instant("Pick when raffle entries close") }),
]);

export const dropSchema = z
  .object({
    title: z.string().trim().min(3, "Give the Drop a title of at least 3 characters").max(80, "Keep the title under 80 characters"), // any script
    slug: slugSchema,
    description: z.string().trim().max(2_000, "Keep the description under 2,000 characters"),
    currency: z.enum(CURRENCIES),
    coverImageUrl: z.url({ protocol: /^https$/, error: "Upload a cover image" }), // protocol option: check the Zod docs
    variants: z
      .array(variantSchema)
      .min(1, "Add at least one variant")
      .max(50, "50 variants at most")
      .refine((vs) => new Set(vs.map((v) => v.sku)).size === vs.length, { error: "Each variant needs its own SKU" }),
    schedule: scheduleSchema,
    access: accessSchema,
  })
  .superRefine((drop, ctx) => {
    // Runs only once every field above is valid (see "Watch out!" in section 10).
    const min = MIN_PRICE_MINOR[drop.currency];
    drop.variants.forEach((variant, index) => {
      if (variant.priceMinor < min) {
        ctx.addIssue({ code: "custom", message: `The minimum price is ${formatMoney(min, drop.currency)}`, path: ["variants", index, "priceMinor"] });
      }
    });
  });

export type DropInput = z.input<typeof dropSchema>; // what the form holds
export type Drop = z.output<typeof dropSchema>; // what parsing returns: trimmed, upper-cased, validated
```

**`src/forms/errors.ts`**: field ids, error flattening and ProblemDetails mapping.

```ts
import type { FieldErrors, FieldPath, FieldValues, UseFormSetError } from "react-hook-form";
import { z } from "zod";

/** Stable DOM ids from field names: "variants.2.sku" becomes "field-variants-2-sku". */
export const fieldId = (name: string) => `field-${name.replace(/\./g, "-")}`;

export type ErrorItem = { name: string; message: string; isField: boolean };

/** Walk RHF's nested errors (objects, arrays, ".root") into a flat list. */
export function flattenErrors<T extends FieldValues>(errors: FieldErrors<T>): ErrorItem[] {
  const items: ErrorItem[] = [];
  const walk = (node: unknown, path: string[]): void => {
    if (typeof node !== "object" || node === null) return;
    if ("message" in node && typeof node.message === "string" && node.message !== "") {
      const name = (path.at(-1) === "root" ? path.slice(0, -1) : path).join(".");
      items.push({ name, message: node.message, isField: path[0] !== "root" });
      return;
    }
    for (const [key, child] of Object.entries(node)) {
      if (key !== "ref" && key !== "types") walk(child, [...path, key]);
    }
  };
  walk(errors, []);
  return items;
}

export const problemSchema = z.object({
  title: z.string().optional(),
  detail: z.string().optional(),
  traceId: z.string().optional(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
});
export type ProblemDetails = z.infer<typeof problemSchema>;

/** "Variants[7].PriceMinor" or "$.variants[7].priceMinor" becomes "variants.7.priceMinor". */
export function toFieldPath(serverKey: string): string {
  return serverKey
    .replace(/^\$\.?/, "")
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .filter(Boolean)
    .map((part) => part.charAt(0).toLowerCase() + part.slice(1))
    .join(".");
}

/** Each server error goes on its field; anything unmatched goes to root.server with the trace ID. */
export function applyProblemDetails<T extends FieldValues>(
  problem: ProblemDetails,
  setError: UseFormSetError<T>,
  isField: (path: string) => path is FieldPath<T>,
): void {
  const unmatched: string[] = [];
  for (const [key, messages] of Object.entries(problem.errors ?? {})) {
    const path = toFieldPath(key);
    if (isField(path)) setError(path, { type: "server", message: messages.join(" ") });
    else unmatched.push(...messages);
  }
  if (unmatched.length > 0 || !problem.errors) {
    const text = unmatched.join(" ") || problem.detail || problem.title || "The server couldn't save this Drop.";
    setError("root.server", { type: "server", message: problem.traceId ? `${text} (Reference: ${problem.traceId})` : text });
  }
}
```

**`src/forms/TextField.tsx`**

```tsx
import type { ComponentProps } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { fieldId } from "./errors";

type TextFieldProps = Omit<ComponentProps<"input">, keyof UseFormRegisterReturn | "id"> & {
  label: string;
  hint?: string;
  error?: string;
  registration: UseFormRegisterReturn;
};

export function TextField({ label, hint, error, registration, ...inputProps }: TextFieldProps) {
  const id = fieldId(registration.name);
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="error">
          <span className="visually-hidden">Error: </span>
          {error}
        </p>
      )}
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...inputProps} {...registration} />
    </div>
  );
}
```

**`src/forms/MoneyInput.tsx`**: shows "1499.00", stores `149900`. Used through `Controller`.

```tsx
import { useState, type Ref } from "react";
import { fractionDigits, parseMoney, type Currency } from "@pulse/contracts/money";

type MoneyInputProps = {
  id: string;
  name: string;
  currency: Currency;
  value: number; // minor units; NaN means blank
  onChange: (minor: number) => void;
  onBlur: () => void;
  ref?: Ref<HTMLInputElement>; // React 19: ref is a plain prop
  invalid?: boolean;
  describedBy?: string;
};

const toText = (minor: number, currency: Currency) =>
  Number.isFinite(minor) ? (minor / 10 ** fractionDigits(currency)).toFixed(fractionDigits(currency)) : "";

export function MoneyInput({ id, name, currency, value, onChange, onBlur, ref, invalid, describedBy }: MoneyInputProps) {
  const [text, setText] = useState(() => toText(value, currency));
  const [editing, setEditing] = useState(false);
  const [lastValue, setLastValue] = useState(value);

  // Value changed from outside (reset, a loaded draft): mirror it unless the user is typing.
  // Object.is, not !==: NaN !== NaN would set state on every render, forever.
  if (!Object.is(value, lastValue)) {
    setLastValue(value);
    if (!editing) setText(toText(value, currency));
  }

  return (
    <input
      id={id}
      name={name}
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={text}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onFocus={() => setEditing(true)}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parseMoney(e.target.value, currency));
      }}
      onBlur={() => {
        setEditing(false);
        if (Number.isFinite(value)) setText(toText(value, currency)); // tidy valid input; keep invalid text to fix
        onBlur();
      }}
    />
  );
}
```

**`src/forms/ErrorSummary.tsx`**

```tsx
import type { Ref } from "react";
import type { FieldErrors, FieldValues } from "react-hook-form";
import { fieldId, flattenErrors } from "./errors";

type ErrorSummaryProps<T extends FieldValues> = { errors: FieldErrors<T>; noun: string; ref?: Ref<HTMLElement> };

export function ErrorSummary<T extends FieldValues>({ errors, noun, ref }: ErrorSummaryProps<T>) {
  const items = flattenErrors(errors);
  if (items.length === 0) return null;

  function focusField(name: string) {
    const target = document.getElementById(fieldId(name));
    target?.focus();
    target?.scrollIntoView({ block: "center" });
  }

  return (
    <section ref={ref} tabIndex={-1} className="error-summary" aria-labelledby="error-summary-title">
      <h2 id="error-summary-title">
        {items.length === 1 ? `There's 1 problem with this ${noun}` : `There are ${items.length} problems with this ${noun}`}
      </h2>
      <ul>
        {items.map((item) => (
          <li key={item.name}>
            {item.isField ? (
              <a
                href={`#${fieldId(item.name)}`}
                onClick={(event) => {
                  event.preventDefault();
                  focusField(item.name);
                }}
              >
                {item.message}
              </a>
            ) : (
              item.message
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
```

Here's the submit lifecycle `DropForm` implements, including where focus goes after each failure:

```mermaid
stateDiagram-v2
  state "Submitting, button disabled" as Submitting
  [*] --> Editing
  Editing --> Validating: Create Drop pressed
  Validating --> Invalid: zodResolver finds issues
  Validating --> Submitting: dropSchema parses
  Submitting --> Created: 2xx with the Drop id
  Submitting --> Rejected: ProblemDetails returned
  Invalid --> Editing: error summary takes focus
  Rejected --> Editing: applyProblemDetails, then the summary takes focus
  Created --> [*]: reset, new Idempotency-Key, onCreated
```

**`src/features/drops/DropForm.tsx`**: RHF + `zodResolver` + `useFieldArray` + `Controller` + server-error mapping.

```tsx
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch, type FieldPath, type SubmitHandler, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { dropSchema, type Drop, type DropInput } from "@pulse/contracts/drop";
import { CURRENCIES } from "@pulse/contracts/money";
import { applyProblemDetails, fieldId, problemSchema, type ProblemDetails } from "../../forms/errors";
import { ErrorSummary } from "../../forms/ErrorSummary";
import { MoneyInput } from "../../forms/MoneyInput";
import { TextField } from "../../forms/TextField";
import { CoverImageField } from "./CoverImageField"; // the upload field from section 13

export type DropFormApi = UseFormReturn<DropInput, unknown, Drop>;

const EMPTY_VARIANT: DropInput["variants"][number] = { sku: "", label: "", priceMinor: Number.NaN, stock: 1, maxPerOrder: 1 };

// Server keys we can place on a field; anything else lands in the summary as a general error.
const DROP_FIELD = /^(title|slug|description|currency|coverImageUrl|schedule\.(startsAt|endsAt)|access\.(kind|waitlistCap|entriesCloseAt)|variants(\.\d+\.(sku|label|priceMinor|stock|maxPerOrder))?)$/;
const isDropField = (path: string): path is FieldPath<DropInput> => DROP_FIELD.test(path);

// datetime-local gives wall-clock text with no zone. Convert in the browser, which knows the user's zone.
const pad = (n: number) => String(n).padStart(2, "0");
const toLocalInput = (iso: string | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const toInstant = (local: string) => {
  const d = new Date(local); // no offset in the string, so JavaScript reads it as local time
  return local && !Number.isNaN(d.getTime()) ? d.toISOString() : "";
};

type CreateResult = { ok: true; id: string } | { ok: false; problem: ProblemDetails };

async function createDrop(drop: Drop, idempotencyKey: string): Promise<CreateResult> {
  const response = await fetch("/api/drops", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey }, // a double click can't create two Drops
    body: JSON.stringify(drop),
  });
  if (response.ok) return { ok: true, id: z.object({ id: z.string() }).parse(await response.json()).id };
  const parsed = problemSchema.safeParse(await response.json().catch(() => null));
  return { ok: false, problem: parsed.success ? parsed.data : { title: `Request failed (${response.status})` } };
}

export function DropForm({ onCreated }: { onCreated: (id: string) => void }) {
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [summaryFocus, setSummaryFocus] = useState(0);
  const summaryRef = useRef<HTMLElement>(null);

  const form = useForm<DropInput, unknown, Drop>({
    resolver: zodResolver(dropSchema),
    mode: "onTouched", // validate on first blur, then live while fixing
    shouldFocusError: false, // the error summary takes focus instead
    defaultValues: {
      title: "",
      slug: "",
      description: "",
      currency: "INR",
      coverImageUrl: "",
      variants: [EMPTY_VARIANT],
      schedule: { startsAt: "", endsAt: "", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      access: { kind: "open" },
    },
  });
  const { register, handleSubmit, setError, reset, formState } = form;
  const { errors, isSubmitting } = formState;

  // Focus after the summary has rendered, not inside the submit handler.
  useEffect(() => {
    if (summaryFocus > 0) summaryRef.current?.focus();
  }, [summaryFocus]);

  const onValid: SubmitHandler<Drop> = async (drop) => {
    const result = await createDrop(drop, idempotencyKey);
    if (result.ok) {
      reset();
      setIdempotencyKey(crypto.randomUUID());
      onCreated(result.id);
      return;
    }
    applyProblemDetails(result.problem, setError, isDropField);
    setSummaryFocus((n) => n + 1);
  };

  return (
    <form noValidate aria-labelledby="drop-form-title" onSubmit={handleSubmit(onValid, () => setSummaryFocus((n) => n + 1))}>
      <h1 id="drop-form-title">Create a Drop</h1>
      <ErrorSummary ref={summaryRef} errors={errors} noun="Drop" />
      <TextField label="Title" registration={register("title")} error={errors.title?.message} />
      <TextField label="Link" hint="pulsestream.app/drops/your-link" autoComplete="off" registration={register("slug")} error={errors.slug?.message} />
      <CoverImageField form={form} />
      <label htmlFor={fieldId("currency")}>Currency</label>
      <select id={fieldId("currency")} {...register("currency")}>
        {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <VariantsFieldset form={form} />
      <DateTimeField form={form} name="schedule.startsAt" label="Starts" />
      <DateTimeField form={form} name="schedule.endsAt" label="Ends" />
      <AccessFields form={form} />
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Creating…" : "Create Drop"}</button>
    </form>
  );
}

function VariantsFieldset({ form }: { form: DropFormApi }) {
  const { control, register, formState } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "variants" });
  const currency = useWatch({ control, name: "currency" }); // re-renders this fieldset only
  const listError = formState.errors.variants?.root?.message ?? formState.errors.variants?.message;

  return (
    <fieldset id={fieldId("variants")} tabIndex={-1}>
      <legend>Variants</legend>
      {listError && <p className="error">{listError}</p>}
      {fields.map((field, index) => {
        const rowErrors = formState.errors.variants?.[index];
        // key={field.id}, never the index: rows get removed and reordered.
        return (
          <fieldset key={field.id}>
            <legend>Variant {index + 1}</legend>
            <TextField label="SKU" autoComplete="off" registration={register(`variants.${index}.sku`)} error={rowErrors?.sku?.message} />
            <TextField label="Name" registration={register(`variants.${index}.label`)} error={rowErrors?.label?.message} />
            <Controller
              control={control}
              name={`variants.${index}.priceMinor`}
              render={({ field: price, fieldState }) => {
                const id = fieldId(price.name);
                return (
                  <div className="field">
                    <label htmlFor={id}>Price ({currency})</label>
                    {fieldState.error && <p id={`${id}-error`} className="error">{fieldState.error.message}</p>}
                    <MoneyInput
                      id={id}
                      name={price.name}
                      currency={currency}
                      value={price.value}
                      onChange={price.onChange}
                      onBlur={price.onBlur}
                      ref={price.ref}
                      invalid={fieldState.invalid}
                      describedBy={fieldState.error ? `${id}-error` : undefined}
                    />
                  </div>
                );
              }}
            />
            <TextField label="Stock" type="number" inputMode="numeric" registration={register(`variants.${index}.stock`, { valueAsNumber: true })} error={rowErrors?.stock?.message} />
            <TextField label="Limit per order" type="number" inputMode="numeric" registration={register(`variants.${index}.maxPerOrder`, { valueAsNumber: true })} error={rowErrors?.maxPerOrder?.message} />
            <button type="button" onClick={() => remove(index)} disabled={fields.length === 1}>Remove variant {index + 1}</button>
          </fieldset>
        );
      })}
      <button type="button" onClick={() => append({ ...EMPTY_VARIANT })}>Add a variant</button>
    </fieldset>
  );
}

type DateFieldName = "schedule.startsAt" | "schedule.endsAt" | "access.entriesCloseAt";

function DateTimeField({ form, name, label }: { form: DropFormApi; name: DateFieldName; label: string }) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => {
        const id = fieldId(name);
        return (
          <div className="field">
            <label htmlFor={id}>{label} (your time zone)</label>
            {fieldState.error && <p id={`${id}-error`} className="error">{fieldState.error.message}</p>}
            <input
              id={id}
              ref={field.ref}
              name={field.name}
              type="datetime-local"
              value={toLocalInput(field.value)}
              onChange={(e) => {
                field.onChange(toInstant(e.target.value));
                // The end-time rules depend on the start, so re-check the end once it has a value.
                if (name === "schedule.startsAt" && form.getValues("schedule.endsAt")) void form.trigger("schedule.endsAt");
              }}
              onBlur={field.onBlur}
              aria-invalid={fieldState.invalid || undefined}
              aria-describedby={fieldState.error ? `${id}-error` : undefined}
            />
          </div>
        );
      }}
    />
  );
}

const ACCESS_LABELS = { open: "Anyone, first come first served", waitlist: "Waitlist", raffle: "Raffle" } as const;

function AccessFields({ form }: { form: DropFormApi }) {
  const kind = useWatch({ control: form.control, name: "access.kind" }); // dependent fields: only this re-renders
  return (
    <fieldset>
      <legend>Who can buy</legend>
      {(["open", "waitlist", "raffle"] as const).map((k) => (
        <label key={k}>
          <input type="radio" value={k} {...form.register("access.kind")} /> {ACCESS_LABELS[k]}
        </label>
      ))}
      {kind === "waitlist" && (
        <TextField
          label="Waitlist size"
          type="number"
          inputMode="numeric"
          registration={form.register("access.waitlistCap", { valueAsNumber: true })}
          error={form.getFieldState("access.waitlistCap", form.formState).error?.message}
        />
      )}
      {kind === "raffle" && <DateTimeField form={form} name="access.entriesCloseAt" label="Raffle entries close" />}
    </fieldset>
  );
}
```

**`src/features/team/InviteTeammateForm.tsx`**: a small form with plain React 19 Actions.

```tsx
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { z } from "zod";
import { problemSchema } from "../../forms/errors";

const inviteSchema = z.object({
  email: z.email({ error: "Enter an email address like name@example.com" }),
  role: z.enum(["manager", "editor"], { error: "Choose a role" }),
});

type Values = { email: string; role: string };
type InviteState =
  | { status: "idle" }
  | { status: "invalid"; fieldErrors: { email?: string[]; role?: string[] }; values: Values }
  | { status: "failed"; message: string; values: Values }
  | { status: "sent"; email: string };

async function inviteAction(_previous: InviteState, formData: FormData): Promise<InviteState> {
  const values: Values = { email: String(formData.get("email") ?? ""), role: String(formData.get("role") ?? "") };
  const parsed = inviteSchema.safeParse(values);
  if (!parsed.success) return { status: "invalid", fieldErrors: z.flattenError(parsed.error).fieldErrors, values };

  const response = await fetch("/api/team/invites", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(parsed.data),
  });
  if (response.ok) return { status: "sent", email: parsed.data.email };

  const problem = problemSchema.safeParse(await response.json().catch(() => null));
  const emailErrors = problem.success ? (problem.data.errors?.Email ?? problem.data.errors?.email) : undefined;
  if (emailErrors) return { status: "invalid", fieldErrors: { email: emailErrors }, values }; // e.g. "already on your team"
  return { status: "failed", message: "We couldn't send the invite. Please try again.", values };
}

function SendButton() {
  const { pending } = useFormStatus(); // must live inside the <form>
  return <button type="submit" disabled={pending}>{pending ? "Sending invite…" : "Send invite"}</button>;
}

export function InviteTeammateForm() {
  const [state, formAction] = useActionState(inviteAction, { status: "idle" });
  // React resets the form after every action; defaultValue brings the typed values back.
  const values = state.status === "invalid" || state.status === "failed" ? state.values : { email: "", role: "editor" };
  const emailError = state.status === "invalid" ? state.fieldErrors.email?.[0] : undefined;

  return (
    <form action={formAction} noValidate aria-labelledby="invite-title">
      <h2 id="invite-title">Invite a teammate</h2>
      <label htmlFor="invite-email">Email</label>
      {emailError && <p id="invite-email-error" className="error">{emailError}</p>}
      <input
        id="invite-email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={values.email}
        aria-invalid={emailError ? true : undefined}
        aria-describedby={emailError ? "invite-email-error" : undefined}
      />
      <fieldset>
        <legend>Role</legend>
        <label><input type="radio" name="role" value="manager" defaultChecked={values.role === "manager"} /> Manager: sees payouts</label>
        <label><input type="radio" name="role" value="editor" defaultChecked={values.role !== "manager"} /> Editor: no payouts</label>
      </fieldset>
      <SendButton />
      <p role="status">{state.status === "sent" ? `Invite sent to ${state.email}.` : ""}</p>
      {state.status === "failed" && <p role="alert">{state.message}</p>}
    </form>
  );
}
```

In PulseStream Web on Next.js ([Chapter 12](#react-server-components)), `inviteAction` moves into a `"use server"` file almost unchanged. It adds an authorisation check, and the form then works before hydration.

### Production guardrails

- [ ] Big forms use uncontrolled inputs; no root `watch()`; `useWatch` and `useFormState` in leaves.
- [ ] One Zod schema per contract in a shared package; BFF and Server Functions re-validate; other servers share fixtures.
- [ ] "Now", database and permission rules stay on the server and return as ProblemDetails.
- [ ] Dates as UTC instants, money as minor units, numbers via `valueAsNumber`.
- [ ] Every ProblemDetails key lands on a field or `root.server` with the `traceId`; no toasts for validation.
- [ ] Labels, `aria-invalid`, `aria-describedby`, fieldsets, and a focused error summary.
- [ ] Field arrays keyed by `field.id`; async checks debounced, abortable and outside the schema.
- [ ] Idempotency keys on submit; buttons disabled only *while* submitting.
- [ ] Default values everywhere; unsaved changes guarded in-app and on tab close.
- [ ] Uploads use short-lived, write-only SAS URLs and are re-checked server-side.
- [ ] Tests cover fixtures, server-error mapping and keyboard-only completion ([Chapter 14](#react-testing)).

## War stories

> **Production war story: the Drop with zero stock.** Before the rewrite, a stock field used `z.coerce.number().min(0)`. A creator cleared it to retype, got distracted and pressed Create. `Number("")` is `0`, so the Drop went live with nothing to sell: "Sold out" at second one. The fix: `valueAsNumber` (blank becomes `NaN`), `z.number({ error: "Enter the stock" })`, and a server rule of at least 1.

> **Production war story: two Drops from one click.** On a slow connection, a creator double-clicked **Create Drop**. The button wasn't disabled while submitting and the request had no idempotency key, so two identical Drops went live and split the audience in half. Now the button is disabled while `isSubmitting`, and the request carries an `Idempotency-Key`, so the API returns the first result for a repeat ([retries and idempotency](#sd-resilience)).

> **Production war story: the form that forgot.** The first React 19 Actions form returned "email already invited" and the email field went blank: React resets uncontrolled fields after an action, whatever the state says. Users retyped, hit the same error and gave up. Returning the submitted values and rendering them as `defaultValue` fixed it, a common pattern in public discussions of React 19's form reset.

## Interview corner

**Q: Controlled or uncontrolled inputs: when would you use each?**
Controlled when the UI reacts to every keystroke (masks, counters, live search); uncontrolled when you need the value on blur or submit. React Hook Form keeps big forms uncontrolled and subscribes components to what they read. More in [Tier 1](#react-interview-tier1).

**Q: How do `useActionState` and `useFormStatus` differ?**
`useActionState` lives in the component that owns the form: it wraps the action, keeps the returned state and exposes `isPending`. `useFormStatus` is read by a *child* of the `<form>`, usually the submit button. More in [Tier 2](#react-interview-tier2).

**Q: Why does `watch()` slow a large form down, and what do you use instead?**
It subscribes the whole form component to every change. Use `useWatch` in the small component that needs the value, or `getValues()` in a handler.

**Q: The client and server disagree about validation. How do you fix it for good?**
One schema shared by every TypeScript side, a shared fixture file for non-TypeScript servers, rules that need "now" or the database kept on the server, and server errors mapped back onto fields from ProblemDetails. More in [Tier 3](#react-interview-tier3).

**Q: Build an accessible multi-step form with variants and server validation.**
One `useForm`, step-by-step `trigger`, `useFieldArray` keyed by `field.id`, the step in the URL, an error summary that takes focus, and ProblemDetails mapping. Practise it in [Live coding and frontend system design](#react-interview-practical).

## Check your understanding

1. An Action returns `{ status: "invalid" }`. What happens to the email the user typed, and how do you keep it?

<details><summary>Answer</summary>

React resets the uncontrolled fields after the action finishes, so it's cleared. Return the submitted values in the state and render them as `defaultValue`.

</details>

2. A blank stock field is validated with `z.coerce.number().min(0)`. What gets saved?

<details><summary>Answer</summary>

`0`, because `Number("")` is `0`. Use `valueAsNumber` (blank becomes `NaN`) with `z.number()` and a minimum of 1.

</details>

3. The server returns `Variants[3].Sku` in `errors`. Where should it appear?

<details><summary>Answer</summary>

Under Variant 4's SKU field, after mapping the key to `variants.3.sku` and calling `setError`, with the error summary listing it and taking focus.

</details>

4. A creator in Pune schedules a Drop for 19:30. Which would you send: `"…T19:30"` or `"…T14:00:00.000Z"`?

<details><summary>Answer</summary>

The instant, `"…T14:00:00.000Z"`, which is 19:30 IST. A wall-clock string makes the server guess, which is how Thursday's countdown read 5 h 30 m.

</details>

5. A three-field "notify me" form on a Next.js page must work before JavaScript loads. React Hook Form or `useActionState`?

<details><summary>Answer</summary>

`useActionState` with a Server Function: the browser can post it before hydration, and three fields need no library.

</details>

## Key takeaways

1. **Decide who owns the value.** Controlled for every-keystroke UI; uncontrolled (React Hook Form) for big forms.
2. **Subscribe narrowly:** `useWatch` and `useFormState` in leaves, never `watch()` at the root for a preview.
3. **React 19 Actions** are perfect for small forms and Server Functions; return values, because React resets the form.
4. **One Zod schema, two types** (`z.input`, `z.output`), shared by every TypeScript side, plus fixtures for the rest.
5. **The server is the authority.** Map ProblemDetails onto fields; keep "now", database and permission rules there.
6. **Send instants and minor units**, never wall-clock strings and floats.
7. **Accessible errors:** labels, `aria-invalid`, `aria-describedby`, a focused error summary, and no disabled-until-valid buttons.

## Sources

- react.dev: `<form>`, `<input>` (controlled and uncontrolled), `useActionState`, `useFormStatus`, Server Functions: https://react.dev/reference/react-dom/components/form
- React blog, "React v19" (December 2024): https://react.dev/blog/2024/12/05/react-19
- React Hook Form docs: `useForm`, `register`, `Controller`, `useFieldArray`, `useWatch`, `useFormState`, `setError`, `trigger`: https://react-hook-form.com/docs
- React Hook Form resolvers (`zodResolver`): https://github.com/react-hook-form/resolvers
- Zod 4 docs: basics, refinements, coercion, error customisation, error formatting (`z.flattenError`), JSON Schema, locales: https://zod.dev/
- TanStack Form docs: https://tanstack.com/form/latest
- React Router docs, `useBlocker`: https://reactrouter.com/
- RFC 9457, Problem Details for HTTP APIs: https://www.rfc-editor.org/rfc/rfc9457
- Microsoft Learn: Handle errors in ASP.NET Core APIs (ProblemDetails), Model validation in ASP.NET Core: https://learn.microsoft.com/aspnet/core/web-api/handle-errors
- Microsoft Learn: Azure Blob Storage, Put Blob and user delegation SAS: https://learn.microsoft.com/azure/storage/blobs/
- MDN: `FormData`, `<input type="datetime-local">`, `XMLHttpRequest.upload`, `beforeunload`, `<progress>`: https://developer.mozilla.org/
- W3C WAI: WCAG 2.2 and the Forms Tutorial: https://www.w3.org/WAI/tutorials/forms/
- GOV.UK Design System, Error summary: https://design-system.service.gov.uk/components/error-summary/
- web.dev, Interaction to Next Paint (INP): https://web.dev/articles/inp
