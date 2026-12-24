---
title: Chapter 10 · Forms and validation
track: React
date: 2026-12-01
summary: The 40-field Drop-creation form lags on every keystroke and its client and server validation disagree. Controlled vs uncontrolled inputs, React 19 form Actions, React Hook Form v7 with field arrays, one Zod 4 schema shared with the server, ProblemDetails mapped back to fields, and accessible errors fix it.
---

A note hangs above the desks: "Festive Capsule. Thursday, 19:30 IST. Do not be late." On Thursday at 19:30, 1.9 million fans open the page, and the page tells them something else. After this chapter, you can build a long form that stays quick while people type. You also know where its rules live, and how it says clearly what is wrong.

## Learning objectives

After reading this page, you'll be able to:

- Choose between controlled and uncontrolled inputs.
- Use React 19 form Actions for small forms.
- Build large forms with React Hook Form and one Zod schema.
- Show server errors next to the right fields.
- Make form errors usable with a keyboard and a screen reader.

## In short

A form is like a small database that the user edits by hand. Two decisions matter most:

- **who holds the typed text** (React state or the DOM, the page itself);
- **who owns the rules** (many separate `if`s or one schema).

This chapter moves PulseBoard's Drop form to **React Hook Form v7** with **one Zod 4 schema** (a description of valid data) that the server side shares. It uses **React 19 form Actions** for small forms.

It puts **ASP.NET Core ProblemDetails** (standard error answers) on the right fields. It makes every error reachable by keyboard and screen reader.

## Words you need

| Word | Simple meaning |
|---|---|
| Controlled input | React state holds the input's value |
| Uncontrolled input | The browser holds the input's value |
| Render | React calls your component to work out the screen |
| Validation | Checking that data is correct |
| Schema | A written description of valid data |
| Resolver | A link that lets the form library use a schema |
| Action | A function called when a form is submitted |
| Submit | Send the form |
| Field array | A repeating group of fields, such as one row per item |
| Hydration | The browser makes server-built HTML interactive |
| Accessibility | People with disabilities can use it |
| Dirty | A form has changes that are not saved |
| Instant | An exact moment in time, with its time zone known |

## The crisis

Three people will tell you on Friday what went wrong. Before you read it, watch what the person at the tablet sees.

**Year 2, late autumn.** Priya is preparing the **Festive Capsule**, her biggest Drop yet. It has 4 sizes in 3 colours (12 variants, or versions), three price levels, a waitlist and a schedule. PulseBoard's form for creating a Drop has grown to **40 fields**.

On Monday, Mohan puts a note above the PulseBoard desks: *"Festive Capsule. Thursday, 19:30 IST. Do not be late."* By Friday, every word of it is tested, and the time most of all.

**Tuesday, 14:02.** Priya's operations lead is typing the description on a tablet, and each letter appears late. Karan (senior React developer) measures it. Every key press renders the whole `DropForm` again: 40 inputs, 12 variant rows, the live preview and a `validateEverything()` call.

That is 46 ms per key press on his laptop, and 190 ms with the CPU slowed 4×. The Performance panel shows an interaction time of **540 ms**. That counts as "poor" for INP (Interaction to Next Paint, the delay from input to screen update; anything over 500 ms is poor).

**15:10.** Priya wants the title "उत्सव Capsule" (a Hindi word plus "Capsule"). The form says *"Title contains invalid characters"*. Someone once wrote `/^[A-Za-z0-9 ]+$/`. The server would have accepted it. They use "Festive Capsule" instead.

**16:20.** Submit. The browser code says the form is valid; the server says `400` (bad request). PulseBoard shows a red pop-up message (toast), *"Something went wrong"*, for four seconds. After three more tries, the operations lead calls Mohan (PulseBoard's product manager). Karan opens the network tab:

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

The server knew exactly what was wrong, field by field. The screen threw that away. By 17:05 they have guessed their way to a save.

**Thursday, 19:30. Launch.** 1.9 million fans are on the Drop page. It says **"Starts in 5 h 30 m"**.

The form had sent `"startsAt": "…T19:30"` with no time zone. Amit's API (Amit, backend engineer #1) read it as UTC (world standard time). So the Drop was set for 01:00 the next morning, India time.

Rajesh (CEO) is on the phone at 19:31. Amit corrects the start time in the database at 19:41. Chat is not kind.

**Friday, the review after the incident.**

> **Karan:** "Two problems. *Speed*: every field is controlled at the top, so one key press renders everything. *Truth*: we have three sets of rules. There are the browser's hand-written checks, the API's checks, and PayFlex's minimum price, which only Amit knew about. They disagreed in both directions."
>
> **Amit:** "And dates. My API got a clock time with no time zone. I guessed UTC. I should not have had to guess."
>
> **Simran (product designer, who leads accessibility):** "And when it failed, the only message was a pop-up that disappeared in four seconds. A screen reader user would not know *which* of 40 fields was wrong."
>
> **You:** "So: let the page itself (the DOM) hold the typed text. Put the rules in one schema. Send exact moments in time, not clock times. And put every server error on its own field."

> **Aha!** None of this is a React bug. React did exactly what the code asked: render from the top on every key press. Forms go wrong through **ownership**: who owns the value, who owns the rules, who owns the clock.

## How it works in plain English

Ask the same question again and again here: who owns this? First the typed text, then the rules, then the mistakes that come back from the server.

> [!IMPORTANT]
> Checks in the browser help the user. The server must still check everything.

### 1. Controlled vs uncontrolled: who owns the value?

**In plain English:** the current text of every input must be stored somewhere. Either React keeps it in state (controlled), or the browser keeps it in the input itself (uncontrolled), and React asks for it when needed.

**The everyday analogy:** a controlled input is like saying a letter aloud to a helper, who checks every word before writing it. An uncontrolled input is writing the letter yourself and handing it over when it is done. One helper is fast. The cost hurts when 40 letters share one desk.

A **controlled** input gets its value from React state. Every key press goes through `onChange`, `setState` and a render before the letter shows. An **uncontrolled** input keeps its value in the DOM, as browsers always have, and React reads it when needed.

```tsx
// Controlled: React owns the value. Every keystroke is setState and a re-render.
const [title, setTitle] = useState("");
<input value={title} onChange={(e) => setTitle(e.target.value)} />;

// Uncontrolled: the DOM owns the value. React reads it later, e.g. new FormData(form).get("title").
<input name="title" defaultValue="" />;
```

Controlled inputs suit screens that react to **every key press**: character counters, input masks (fixed formats), live search. Uncontrolled inputs suit values you only need **when the field loses focus or on submit**. That is most fields in most forms.

> **Watch out!** Do not switch an input from uncontrolled to controlled (a `value` that starts as `undefined` and later becomes text). React warns "changing an uncontrolled input to be controlled". Choose one way for each input, and give controlled inputs a clear start value, such as `""`.

> **Boundary check:** "uncontrolled" does not mean "unknown". React Hook Form and `FormData` read the value whenever you ask. What you lose is free reaction to every key press. A character counter or input mask still needs a controlled input, or a small component that watches the value.

**Edge cases and exceptions:**

- **`defaultValue` only works on the first render.** Changing it later does not change the input. To load a saved draft, call RHF's `reset(draft)`, or create the input again with a new `key`.
- **File inputs are always uncontrolled.** For security, code cannot set their value. So read `files` in the change handler.

### 2. What "controlled everything" costs

**In plain English:** say the state of the whole form is at the top. Then every key press makes React render the whole form, even the 39 fields you did not touch.

**The everyday analogy:** a restaurant that prints the whole menu again every time one price changes. Each print is quick. Printing 40 pages for every edit is not.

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

Do the maths: about 5 key presses a second, at 190 ms each, keeps the tablet's main thread almost always busy. So letters appear late. For example, the word "Festive" has seven letters. That is seven renders and more than 1.3 seconds of work, for one word in one field. The **React Compiler** ([Chapter 11](#react-performance)) would skip children whose props did not change.

"So we switch it on, and we're done?" asks Rohan.

"It helps," says Karan. "But the top component and the check of the whole form still run again."

Keeping the typed text outside React's rendering removes the work, not just saves it.

> **Boundary check:** this cost grows with the size of the form and the slowness of the device. A login form with five fields, controlled at the top, is perfectly fine. Measure before you change anything.

### 3. The platform already has a form engine

**In plain English:** browsers already know how to collect, check and send a form. Good React form tools use that instead of building it again.

Browsers have had forms for 30 years. They include `name` attributes, `<label>`, `required`, `type="email"`, submit with Enter, autofill, password managers, and `FormData`, which collects every named field in one call. Modern React form tools build *on top of* this. **React 19 Actions** use `FormData` directly. **React Hook Form** keeps inputs uncontrolled and reads them through refs.

### 4. React 19 form Actions

**In plain English:** a form Action is "the function to run when this form is sent". React calls it with the form data and tracks whether it is still running. So you do not write `isLoading` by hand.

**The everyday analogy:** a post office counter. You give the envelope (`FormData`), the worker shows a "processing" sign (`isPending`), and you get a receipt (the returned state). But this worker is very tidy. When the action finishes, React clears the counter and empties the form fields, whatever the receipt says.

React 19 lets you give a **function** to a form's `action`. When the form is sent, React calls it with the form's `FormData` inside a **transition** (a low-priority update, so the screen still responds). React tracks the waiting state.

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

Two more hooks complete this:

- **`useActionState(action, initialState)`** returns `[state, formAction, isPending]`. Your action receives `(previousState, formData)` and **returns the next state**: field errors, a message, the sent values. Several sends are handled one after another.
- **`useFormStatus()`** (from `react-dom`) tells a component *inside* a `<form>` whether it is being sent: `{ pending, data, method, action }`. If you call it in the component that *renders* the `<form>`, it always says "not pending".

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

> **Watch out!** After the action finishes, React **resets** the form's uncontrolled fields, even when your state says "invalid email". Return the sent values in the state and use them as `defaultValue`, so the reset brings them back (see `InviteTeammateForm` below). `react-dom` also has `requestFormReset` to control this yourself; check react.dev.

Errors **thrown** in an action go to the nearest error boundary. Wrong input is expected, so **return** it as state. Throw only for real crashes.

> **Boundary check:** Actions give you waiting state, order and reset. They do not give you checks for each field, field arrays or change tracking. For a three-field invite form that is enough. For PulseBoard's 40 fields, you would be building React Hook Form again by hand.

**Edge cases and exceptions:**

- **The first argument is the previous state.** With `useActionState`, an action written as `(formData) => ...` receives the state, so `formData.get` fails. Use `(previous, formData)`.

### 5. Progressive enhancement with Server Functions

**In plain English:** the same form works before JavaScript arrives, because the browser can send it to the server by itself.

**The everyday analogy:** a shop door with a handle *and* an automatic opener. If the opener is not working yet (JavaScript still loading), you can still push the door.

With Server Functions (Next.js, [Chapter 12](#react-server-components)), the action can be a `"use server"` function. Then the `<form>` works **before JavaScript loads**: the browser sends it and the server runs the action. For example, a fan on a train taps Follow before the JavaScript has arrived. The tap still counts. After hydration, the browser code takes over sending. `useActionState` accepts an optional permalink (page address) argument for this (check react.dev). PulseStream Web's Follow and checkout forms get the full version in Chapter 12.

"And PulseBoard?" asks Rohan. "Does our Drop form get that, too?"

"No," says Vivek. "PulseBoard is a Vite SPA, so its actions run in the browser. Without JavaScript, there isn't even a form to send."

> **Watch out!** A Server Function is a **public HTTP address**. Check its input with the same schema, and check permission inside it, every time ([Chapter 15](#react-security)).

### 6. React Hook Form: refs plus subscriptions

**In plain English:** React Hook Form lets the browser hold the typed text. It tells React to render again only the parts of the screen that asked about that field.

**The everyday analogy:** a newspaper with sections. The sports fan gets the sports page, not the whole paper printed again every time a score changes. But a newspaper asks before you subscribe. In RHF, you subscribe just by *reading* a value during render. So one careless read at the top subscribes the whole form.

**React Hook Form v7** (v8 is in beta) has two main ideas:

1. **Inputs stay uncontrolled.** `register("title")` returns `{ name, ref, onChange, onBlur }`. Spread it onto an `<input>`, and the library follows the element through its ref. Typing does not change React state.
2. **You render again only for what you read.** `formState` is a Proxy (an object that notices what you read). Reading `formState.errors` during render *subscribes* that component to errors and nothing else. `useWatch` and `useFormState` do the same in a **child**, so only that child renders again.

**Validation modes** decide *when* the rules run:

| `mode` | First validation | Good for |
|---|---|---|
| `onSubmit` (default) | On submit; then live while you fix (`reValidateMode: "onChange"`) | Short forms |
| `onTouched` | When a field first loses focus, then on every change | Long forms: no errors while first typing, instant feedback while fixing |
| `onBlur` | On every blur | Fields with expensive checks |
| `onChange` | On every key press | Rarely: the most renders and the most early errors |

With a **resolver** (`zodResolver(schema)`), every check runs your Zod schema, and RHF puts each problem on its field by path. Keep *all* rules in the schema. Do not mix in rules on `register`.

> **Production war story:** Rohan (junior React developer) added a live preview card with `const values = watch()` at the top of `DropForm`. That subscribes the **whole form** to every key press, and the 46 ms renders came back. The fix moves the watching into the component that needs it:

```tsx
function DropPreview({ control }: { control: DropFormApi["control"] }) {
  const [title, variants] = useWatch({ control, name: ["title", "variants"] }); // only this re-renders
  return <p className="drop-preview">{title || "Untitled Drop"} · {variants.length} variants</p>;
}
```

A simple rule: use `getValues()` in event handlers (no subscription). Use `useWatch` in a small child component. Use `watch()` at the top only when the top really depends on the value.

**A real-life worked example: one key press in the description.** Karan measures it after the rewrite:

| | Controlled at the root | RHF, `mode: "onTouched"` |
|---|---|---|
| Components re-rendered | `DropForm`, 40 inputs, 12 variant rows, preview | None: the preview watches title and variants, not the description |
| Whole-form validation | Every keystroke | Only after the field is touched, then on change |
| Time on the throttled tablet | 190 ms | A few ms (illustrative) |

**Edge cases and exceptions:**

- **`formState` subscribes only when you read it during render.** Reading `formState.isDirty` for the first time inside a click handler gives an old answer. Take what you need in the component body.

> **Mini-challenge:** Rohan adds a "characters left" counter for the description and writes `const description = form.watch("description")` in `DropForm`. Typing in the description is slow again. What did he subscribe, and where should the counter be?

<details><summary>Answer</summary>

`watch("description")` at the top renders `DropForm` (and everything inside it) again on every key press in the description. Move the counter into a small `DescriptionCounter` that calls `useWatch({ control, name: "description" })`. Only it renders again.

</details>

### 7. `register` vs `Controller`

**In plain English:** use `register` for inputs that behave like the browser's own. `Controller` is an adapter for everything else.

**The everyday analogy:** a travel plug adapter. A local plug goes straight into the socket (`register`). A foreign plug needs an adapter in between (`Controller`).

`register` suits anything that behaves like a built-in input (`<input>`, `<select>`, `<textarea>`). **`Controller`** (or `useController`) is for inputs that do not: date pickers, rich text editors, select boxes from UI libraries, and PulseBoard's price input.

"Why does the price need an adapter?" asks Rohan. "It's only a number."

"It's two," says Karan. "Priya reads 1,499.00. The form keeps the whole number `149900`, in paise, the small unit of the rupee."

Its render function gets `field` (`value`, `onChange`, `onBlur`, `name`, `ref`) and `fieldState` (`error`, `invalid`). Only that field renders again when its value changes.

Pass `field.ref` to the real element that can take focus, so the field can be focused. In React 19, `ref` is a normal prop ([Chapter 4](#react-refs)), so you need no `forwardRef`. UI libraries such as React Aria or Radix-based components ([Chapter 13](#react-a11y-design-system)) connect the same way.

**Edge cases and exceptions:**

- **`field.value` may be `undefined`** if there is no default value. Then the inner input changes from uncontrolled to controlled. Give every `Controller` field a default (the code uses `Number.NaN` for an empty price).

### 8. Field arrays: `useFieldArray`

**In plain English:** a field array is a repeating group of fields, like one row for each variant, that the user can add, remove and reorder.

**The everyday analogy:** a seating plan with name cards. If cards are tied to seat numbers instead of guests, removing one guest moves everyone up, but the dinners stay where they were.

Variants are a **list of objects** that the user can add to, remove from and reorder. `useFieldArray({ control, name: "variants" })` returns `fields` plus `append`, `remove`, `insert`, `move`, `swap`, `update` and `replace`. Two rules:

- **Use `field.id` as the key**, never the position number (index). With index keys, if you remove row 3 of 12, rows 4 to 12 get the wrong page inputs. This is the same bug as `key={index}` in [Chapter 1](#react-how-it-works).
- **Field arrays hold objects**, not plain text values. For a list of tags, use `{ value: string }[]`.

Register inner fields with template paths, ``register(`variants.${index}.sku`)``. TypeScript checks them against your form type.

**A real-life worked example: removing variant 3 of 12.** With `key={index}`, React keeps page input 3 and drops input 12. Input 3 still shows the deleted row's text, "FC-BLK-M", while RHF's values say row 3 is now "FC-BLK-L". The screen and the data disagree until something renders the field again. With `key={field.id}`, React removes the right row, and every input stays with its data.

**Edge cases and exceptions:**

- **`append` a complete object.** Missing fields start as `undefined`, which causes uncontrolled-to-controlled warnings and strange checks. The code spreads `EMPTY_VARIANT`.

### 9. Dependent fields and async validation

**In plain English:** some fields depend on others (show the waitlist size only for waitlist Drops). Some checks need the server (is this link free?). Both should cost as little as possible while the user types.

**The everyday analogy:** a booking form that asks about a high chair only after you say "with a child". And a host who checks a table is free while you look, but only confirms it when you book.

**Dependent fields.** The waitlist size field exists only when "Who can buy" is "Waitlist". A small `AccessFields` component reads `access.kind` with `useWatch`, so only it renders again. Rules across fields (end after start) live in the schema.

To check field B again when A changes, call `trigger("B")` in A's handler (`register` also has a `deps` option).

**Async validation** (is this link taken?) should wait until typing stops, be cancellable, and be treated only as **helpful advice**. The database's unique index (a rule that blocks repeats) decides on submit.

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

Keep network checks **out of the Zod schema**. A resolver runs the whole schema again on every check. So an async rule in it would call your API on every key press after the first submit.

> **Boundary check:** the check for a free link is advice, not a booking. Between "available" and Create, someone else can take the link. For example, two creators type `diwali-drop` in the same minute. Both read "available", and only one of them gets it. The database's unique index decides, and its error comes back through section 11.

**Edge cases and exceptions:**

- **`setError` does not stay.** RHF clears a manual error the next time the field passes the resolver's check. So "taken" disappears on the next key press until the delayed check sets it again. That is acceptable here, because the server has the final say.

### 10. Zod 4: one schema, two types, every side

**Zod 4** (currently 4.6) describes the *shape and rules* of data once. From that one description you get checks while the app runs, TypeScript types and error messages.

**In plain English:** a schema is one written description of what correct data looks like. From it you get the checks, the types and the messages, so they cannot drift apart.

**The everyday analogy:** a building rule book. The architect, builder and inspector all use the same book, so nobody argues about stair heights at the end. But one member of this team can't open the book. PulseStream's C# API cannot read a TypeScript schema, so it shares the test examples instead.

**Input and output types.** Schemas can change values (`.trim()`, `.toLowerCase()`), so there are two types. `z.input<typeof dropSchema>` is what the form holds. `z.output` (the same as `z.infer`) is what checking returns. React Hook Form takes both, `useForm<DropInput, unknown, Drop>`, and `handleSubmit` receives the **checked, trimmed** output. Use a recent `@hookform/resolvers` (v5 or later) for Zod 4; check its docs.

**Refinements** add rules across fields: `.refine(fn, { error, path })`, or `.superRefine` for several problems (still supported; `.check()` is Zod 4's newer low-level API). Set the `path` to the field the user must fix.

> **Watch out!** By default, a rule on a whole object only runs **after the object's own fields are correct**. This is because Zod checks types before it calls your function. So PulseBoard's "minimum price for this currency" rule appears only after everything else passes. That is surprising in a multi-step form. Zod 4's `when` option can run a rule earlier; check the docs.

**Type conversion traps (coercion).** HTML inputs give text, and the converters have traps:

| Input | Tempting | What happens | Instead |
|---|---|---|---|
| Empty number field | `z.coerce.number()` | `Number("")` is `0`, which passes `min(0)` | `valueAsNumber: true` (empty becomes `NaN`) with `z.number({ error: "Enter the stock" })` |
| `"false"` from a select | `z.coerce.boolean()` | `Boolean("false")` is `true` | `z.enum(["true", "false"])` with a transform, or `z.stringbool()` |
| `datetime-local` value | Send it as it is | `"…T19:30"` has no time zone; the server guesses | Turn it into an exact moment in the browser; check with `z.iso.datetime()` |
| Money | Decimals like `14.99` | Rounding errors | Whole numbers of **small units** (paise, cents); `Intl.NumberFormat` to show it |

In Zod 4, `z.coerce.number()` also has the input type `unknown`, which makes form typing awkward. Convert at the input and keep the schema strict.

**Error messages and languages (i18n).** Every check takes a message, as text or as `{ error: "..." }`. This is Zod 4's single error setting; `message` still works but is deprecated. For the global launch ([Chapter 13](#react-a11y-design-system)), you can load a built-in Zod language with `z.config(...)` (check the docs for the list).

Or make messages **translation keys** (`"drop.title.tooShort"`) and translate them on screen. PulseStream uses keys, so all product text is in one translation system.

**Keep out of the shared schema** anything that needs "now" (device clocks differ), the database ("this link is unique") or permissions ("may sell in Japan"). For example, the clock of a tablet is ten minutes fast. It would refuse a start time that is really five minutes away. The server checks those, and they come back as errors. That is section 11.

**Sharing the schema.** It lives in a small package, `@pulse/contracts`. PulseBoard's form checks with it. Vivek (full-stack TypeScript developer) checks with the *same import* in the BFF and later in Server Functions.

Amit's API is ASP.NET Core, and C# cannot import a TypeScript schema. So the team shares **tests**: a file of correct and wrong Drops. Both the Zod tests and the API's integration tests run it in CI (the automatic build).

If you change a rule on one side, the other side's build fails. Zod 4's `z.toJSONSchema()` can also export the schema for docs or code generation.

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

> **Aha!** Checking in the browser is **user experience**: fast and friendly, before anything is sent. Checking on the server is **the truth**: it protects your data from every sender, even command line tools like curl. You need both, and they must agree. So one schema plus shared examples is better than two hand-written sets of rules.

**A real-life worked example: "उत्सव Capsule".** The old browser check was `/^[A-Za-z0-9 ]+$/`, so Hindi letters (Devanagari) failed. The shared schema has no character pattern on titles, only `.trim().min(3).max(80)`. The same rule is in the example file: `{ "title": "उत्सव Capsule", "valid": true }`.

> **Boundary check:** one schema makes the *rules* agree, not the *environment*. Rules that need the clock, the database or permissions cannot be shared. The C# side agrees with Zod only as far as the examples test.

**Edge cases and exceptions:**

- **`.max(80)` counts UTF-16 code units** (internal storage pieces), not the characters a reader sees. An emoji counts as 2, and the joined letter "त्स" counts as 3. C#'s `string.Length` counts the same way, so browser and server agree. But a title can feel "full" early.

> **Mini-challenge:** Rohan adds a "Show stock publicly?" select box with options `"true"` and `"false"`, checked with `z.coerce.boolean()`. Priya chooses "false". What do buyers see?

<details><summary>Answer</summary>

The stock count. `Boolean("false")` is `true`, because any text that is not empty counts as true. Use `z.stringbool()` (which understands "true" and "false"), or `z.enum(["true", "false"])` with a transform, as the table says.

</details>

### 11. Mapping server errors back to fields

**In plain English:** the server makes the final decision, and it says exactly which field is wrong. Your job is to put each of its messages next to the right field, not in a vague pop-up.

**The everyday analogy:** a marked exam paper. A teacher who writes "see question 8" next to the problem helps you. One who writes "some answers are wrong" on the front does not. The 16:20 pop-up was the note on the front.

An ASP.NET Core API with `[ApiController]` rejects bad input with **`ValidationProblemDetails`**, the RFC 9457 Problem Details format. It has `title`, `status`, `traceId` and `errors`, which links keys to messages (Minimal APIs: `Results.ValidationProblem`). Keys may look like `Variants[7].PriceMinor` or `$.variants[7].priceMinor`, depending on settings. React Hook Form wants `variants.7.priceMinor`.

```mermaid
flowchart LR
  P["400 response<br/>key Variants 7 PriceMinor"] --> N["Normalise the key<br/>to variants.7.priceMinor"]
  N --> K["Known field?"]
  K -->|"yes"| SE["setError on that field"]
  K -->|"no"| RE["setError on root.server<br/>with the traceId"]
  SE --> SUM["Error summary lists it<br/>and takes focus"]
  RE --> SUM
```

`setError(name, { type: "server", message })` shows a message just as if the schema had found it. Errors under `root.*` belong to no field and stay until the next submit. Include the `traceId` so support can find the request ([Chapter 8](#react-server-state)).

**A real-life worked example: Tuesday's 400, again.** The same answer from the crisis now appears like this:

| Server key | Field path | Where Priya's team sees it |
|---|---|---|
| `Variants[7].PriceMinor` | `variants.7.priceMinor` | Under **Variant 8**'s price: "The minimum price is ₹49.00." |
| `Variants[11].Sku` | `variants.11.sku` | Under **Variant 12**'s SKU |

The error summary says "There are 2 problems with this Drop" and takes focus. Each item links to its field. Index 7 is "Variant 8" because the screen counts from 1.

**Edge cases and exceptions:**

- **Errors on a step you are not on.** In the step-by-step form (section 14), there may be an error on `title` while the user is on the schedule step. Change steps before you move focus. If not, the summary link points at nothing.

### 12. Accessible forms

**In plain English:** an accessible form tells everyone, including people who use a keyboard or a screen reader, what each field is, what went wrong and where.

**The everyday analogy:** airport signs. Gate numbers, arrows and spoken messages work for people who cannot see the screen or cannot hear the speakers, because the information comes in more than one way.

Simran's checklist, which is also about what WCAG 2.2 (web accessibility standard) asks for in 1.3.1, 3.3.1, 3.3.2, 3.3.3 and 4.1.3:

- **Every input has a visible `<label>`** linked by `htmlFor` and `id`. Placeholder text is not a label.
- **Errors are text next to the field**, linked with `aria-describedby` (hints too), and the field gets `aria-invalid="true"`. Never use colour alone.
- **After a failed submit, focus an error summary** at the top. It has a heading ("There are 3 problems with this Drop") and one link per error that focuses the field. This is the GOV.UK Design System pattern, tested with real users. For short forms, focusing the **first wrong field** also works (RHF's default `shouldFocusError`). Choose one; two focus moves fight each other.
- **Group related inputs** with `<fieldset>` and `<legend>`: each variant row, and the "Who can buy" radios.
- **Do not disable the submit button** to show "invalid": users cannot find out why. Disabling *while sending* is fine.
- **Announce results** with a live region (an area the screen reader reads when it changes): `role="status"` for "Invite sent", `role="alert"` only for urgent failures.
- **Use `noValidate`** when you show your own messages, but keep `type="email"`, `inputMode` and `autoComplete` for phone keyboards and autofill.
- **WCAG 2.2's Redundant Entry rule (3.3.7)** says a multi-step form must not make people type the same information twice.

**A real-life worked example: the 16:20 failure, heard.**

- Before: a screen reader user presses Create, hears nothing useful, and the pop-up is gone in four seconds.
- After: focus moves to the summary, which says "There are 2 problems with this Drop", then a list of links. Choosing the first moves focus to Variant 8's price, which reads its label, that it is invalid and the message (words differ between screen readers).

> **Boundary check:** the checklist covers the most common WCAG rules for forms. It does not prove the form is easy to use. Test every big form once with only a keyboard and once with a screen reader ([Chapter 13](#react-a11y-design-system)).

### 13. File uploads with progress

**In plain English:** big files do not go through your API. The API gives a one-time, short permission to write one file, and the browser sends the file straight to storage.

**The everyday analogy:** a hotel gives a delivery person a key card that opens one room for ten minutes, instead of carrying every parcel through the front desk. But anyone who holds the card in those minutes can use it. That is why it is short-lived and limited to one file.

The Drop's cover image goes straight to Azure Blob Storage (file storage), not through Amit's API. The API gives a short-lived, write-only **SAS URL** (a web address with permission built in) for one file. The browser sends the file there with `PUT`, and the form stores the public URL. Here is the round trip:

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

`fetch` has no upload progress event, so the older `XMLHttpRequest` does this job:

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

The field that `DropForm` shows puts the URL into the form with `setValue`:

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

The storage account needs a CORS rule for PulseBoard's site. For very large files, the Azure Storage SDK's block uploads add retries.

"The file picker asks for images," says Rohan. "So only images arrive?"

"`accept` is only a hint, not a protection," says Amit. "The server checks type and size again after the upload."

> **Boundary check:** a write-only SAS limits what a leaked URL can do, but it does not check the file. Type, size and content are checked after upload. The form only trusts the `publicUrl` it got from the API.

**Edge cases and exceptions:**

- **Choosing a second file during an upload** starts a second request, and the slower one wins. Keep the current `XMLHttpRequest` and call `abort()` on it before you start another.

### 14. Multi-step wizards

**In plain English:** a wizard splits one long form into steps. It is still one form with one set of values.

**The everyday analogy:** airline check-in: passport, then seat, then bags. It is one booking. Each screen checks its own part before you go on.

Forty fields fit better in three steps.

"Three steps, so three forms?" asks Mohan.

"One form," says Karan. "If you go back from step 3 to step 1, your title is still there."

So keep **one `useForm`** for the whole wizard. Steps that are not shown keep their values, because `shouldUnregister` is `false` by default. Check only the current step before you move on:

```ts
const STEP_FIELDS = {
  details: ["title", "slug", "description", "coverImageUrl"],
  variants: ["currency", "variants"],
  schedule: ["schedule", "access"],
} as const satisfies Record<string, readonly FieldPath<DropInput>[]>;

const ok = await form.trigger([...STEP_FIELDS[step]], { shouldFocus: true });
if (ok) goTo(nextStep);
```

Put the step in the URL (`?step=variants`, [Chapter 9](#react-routing)) so Back and refresh work. Save drafts to the server. Remember that rules on the whole object do not run until the last step.

**Edge cases and exceptions:**

- **`trigger("variants")` checks the whole list**, so one bad row stops the step. Say which row in the step's message, for example "Variant 9 needs a stock number".

### 15. Dirty tracking and unsaved changes

**In plain English:** dirty tracking compares what is on screen with what was loaded. Then you can warn before unsaved work is lost.

**The everyday analogy:** the dot a text editor shows on the close button when the file has unsaved changes.

`formState.isDirty` is `true` when any value differs from `defaultValues` (so **every** field needs one). `dirtyFields` says which ones differ. For example, somebody changes the title and then types the old title again. The form is not dirty any more.

"Do creators get this question every time they leave?" asks Mohan.

"Only when something would be lost," says Karan. "No change, no question."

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

Browsers show their own general "leave site?" message. After saving, call `reset(savedValues)` *before* you change page, so the blocker lets you go.

**Edge cases and exceptions:**

- **`beforeunload` cannot be trusted on phones**, where tabs are often closed without it (MDN says so). Save drafts to the server as well as warning.

## Trade-offs and anti-patterns

Read the column "Don't use when" first. It decides faster than the praise.

| Concept | Why | Use when | Don't use when | Pros | Cons |
|---|---|---|---|---|---|
| **Controlled inputs** | React owns every key press | Masks, counters, live search, values calculated elsewhere | Every field of a 40-field form | Easy to understand; the value is always in state | A render per key press; cost grows with form size |
| **`<form action>` and `useActionState`** | Built-in forms with waiting state managed by React | Small forms; Server Functions; working before JavaScript loads | Big browser-only forms with field arrays and live checks | No library; works before hydration with Server Functions | The automatic reset surprises people; you write the checking code yourself |
| **React Hook Form** | Uncontrolled inputs with subscriptions | Large, changing forms with a lot of browser logic | A two-field form (plain Actions are enough) | Few renders, field arrays, resolvers, change tracking | Its own API to learn; `Controller` for custom inputs |
| **One shared Zod schema** | One set of rules for all TypeScript code | Any form whose server uses TypeScript or shares test examples | Rules that need "now", the database or permissions | Types and rules cannot drift; checked, trimmed output | Rules across fields run last; non-TypeScript servers need test examples |

### Choosing a form approach

"So which one is the best?" asks Mohan.

"The invite form has three fields, and plain Actions are enough," says Karan. "The Drop form has 40. There, I want React Hook Form."

| | Plain Actions (`<form action>`, `useActionState`, `useFormStatus`) | React Hook Form v7 | TanStack Form |
|---|---|---|---|
| **Who holds the value** | The DOM; read once as `FormData` | The DOM through refs, plus subscriptions | Its own store with fine-grained subscriptions |
| **Validation** | Your code in the action (Zod `safeParse`) | Resolvers (Zod), modes, `setError` | Field and form validators; Standard Schema support |
| **Field arrays** | Manual (`name="variants.0.sku"` conventions) | `useFieldArray` | Array fields built in |
| **Works before hydration** | Yes, with Server Functions | No (client-side) | Check its docs for framework integrations |
| **Maturity** | React core since 19.0 | Mature; v8 in beta | Has a v1 release; check its docs for current status |

> **Legacy vs modern:** class forms kept every field in `this.state` with `this.setState({ [e.target.name]: e.target.value })`: everything controlled. Formik made that pleasant but was still controlled at the top. Redux Form sent every key press through the Redux store, a well-known speed problem. Angular's Reactive Forms keep the data *outside* rendering, close to React Hook Form's idea. Vue's `v-model` and Svelte's `bind:value` look controlled, but their fine-grained updates make key presses cheap.

### Common mistakes

"Number two was me," says Rohan.

"Number six was all of us," says Amit. "The form didn't say the time zone, and my API didn't ask."

1. Every field controlled at the top of a big form.
2. `watch()` at the top to feed one small preview. Use `useWatch` in the preview.
3. Position numbers as keys in field arrays.
4. Browser rules copied by hand from the server, which then drift apart.
5. `z.coerce.number()` on optional number inputs: empty becomes 0.
6. Sending clock times without a time zone.
7. A pop-up for input errors. Errors belong on fields, plus a summary.
8. Disabling submit until the form is correct. Users cannot find out why.
9. Async checks inside the resolver schema, run again on every key press.

### How to choose

> **The rule:**
>
> - Small form, or one that must work before JavaScript loads? Use `<form action>` with `useActionState`.
> - Big, changing form with a lot of browser logic? Use React Hook Form with `zodResolver` and `useFieldArray`, and `Controller` only where needed.
> - In both cases, write the rules **once** in Zod and check again on the server.
> - Put server errors on fields.
> - Send exact moments and small money units, never clock time text or decimals.

## The production code

While you read, look for the rules. They stand in one schema, and both sides ask it.

> [!TIP]
> Turn off the submit button while a form is sending. It helps to stop double requests.

PulseBoard's Drop editor (cut down to the fields that teach something; the real one has 40) and a small Actions form. The tools are React 19.3, React Hook Form v7, `@hookform/resolvers` with `zodResolver`, Zod 4 and Vite. Components are plain typed functions with named exports. There is no `React.FC`, `forwardRef` or `defaultProps`.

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

Here is the life of a submit in `DropForm`, including where focus goes after each failure:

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

In PulseStream Web on Next.js ([Chapter 12](#react-server-components)), `inviteAction` moves into a `"use server"` file almost unchanged. It adds a permission check, and the form then works before hydration.

### Production guardrails

"Which line would have saved Thursday?" asks Mohan.

"The fourth," says Karan. "It's about dates."

- [ ] Big forms use uncontrolled inputs; no `watch()` at the top; `useWatch` and `useFormState` in small child components.
- [ ] One Zod schema per data contract in a shared package; BFF and Server Functions check again; other servers share test examples.
- [ ] Rules about "now", the database and permissions stay on the server and come back as ProblemDetails.
- [ ] Dates as exact UTC moments, money in small units, numbers with `valueAsNumber`.
- [ ] Every ProblemDetails key goes to a field or to `root.server` with the `traceId`; no pop-ups for input errors.
- [ ] Labels, `aria-invalid`, `aria-describedby`, fieldsets, and an error summary that takes focus.
- [ ] Field arrays keyed by `field.id`; async checks delayed, cancellable and outside the schema.
- [ ] Idempotency keys (IDs that stop double sends) on submit; buttons disabled only *while* sending.
- [ ] Default values everywhere; unsaved changes protected inside the app and when the tab closes.
- [ ] Uploads use short-lived, write-only SAS URLs and are checked again on the server.
- [ ] Tests cover the shared examples, server error mapping and completing the form with only a keyboard ([Chapter 14](#react-testing)).

## War stories

Nobody does anything strange in these stories. Somebody clears a field, somebody clicks twice, and somebody types an email.

> **Production war story: the Drop with zero stock.** Before the rewrite, a stock field used `z.coerce.number().min(0)`. A creator cleared it to type again, got distracted and pressed Create. `Number("")` is `0`, so the Drop went live with nothing to sell: "Sold out" from the first second. The fix: `valueAsNumber` (empty becomes `NaN`), `z.number({ error: "Enter the stock" })`, and a server rule of at least 1.

> **Production war story: two Drops from one click.** On a slow connection, a creator double-clicked **Create Drop**. The button was not disabled while sending, and the request had no idempotency key. So two identical Drops went live and split the audience in half. Now the button is disabled while `isSubmitting`. The request carries an `Idempotency-Key`, so the API returns the first result for a repeat ([retries and idempotency](#sd-resilience)).

> **Production war story: the form that forgot.** The first React 19 Actions form returned "email already invited", and the email field became empty. React resets uncontrolled fields after an action, whatever the state says. Users typed again, got the same error and gave up. Returning the sent values and using them as `defaultValue` fixed it. This is a common topic in public discussions of React 19's form reset.

## Interview corner

"So React Hook Form is always better?" asks the interviewer.

"Not for a login form with five fields," you say. "I'd measure before I change anything."

Answer the next questions in your own words first, and name a form each time.

**Q: Controlled or uncontrolled inputs: when would you use each?**
Use controlled when the screen reacts to every key press (masks, counters, live search). Use uncontrolled when you need the value only on blur (leaving the field) or submit. React Hook Form keeps big forms uncontrolled, and components subscribe to what they read. More in [Tier 1](#react-interview-tier1).

**Q: How do `useActionState` and `useFormStatus` differ?**
`useActionState` is used in the component that owns the form. It wraps the action, keeps the returned state and gives `isPending`. `useFormStatus` is read by a *child* of the `<form>`, usually the submit button. More in [Tier 2](#react-interview-tier2).

**Q: Why does `watch()` slow a large form down, and what do you use instead?**
It subscribes the whole form component to every change. Use `useWatch` in the small component that needs the value, or `getValues()` in a handler.

**Q: The client and server disagree about validation. How do you fix it for good?**
Use one schema shared by all TypeScript code, and a shared test example file for other servers. Keep rules that need "now" or the database on the server. Put server errors back on fields from ProblemDetails. More in [Tier 3](#react-interview-tier3).

**Q: Build an accessible multi-step form with variants and server validation.**
Use one `useForm`, with `trigger` for each step. Use `useFieldArray` keyed by `field.id`, and keep the step in the URL. Add an error summary that takes focus, and ProblemDetails mapping. Practise it in [Live coding and frontend system design](#react-interview-practical).

## Check your understanding

1. An Action returns `{ status: "invalid" }`. What happens to the email the user typed, and how do you keep it?

<details><summary>Answer</summary>

React resets the uncontrolled fields after the action finishes, so it is cleared. Return the sent values in the state and use them as `defaultValue`.

</details>

2. A blank stock field is validated with `z.coerce.number().min(0)`. What gets saved?

<details><summary>Answer</summary>

`0`, because `Number("")` is `0`. Use `valueAsNumber` (empty becomes `NaN`) with `z.number()` and a minimum of 1.

</details>

3. The server returns `Variants[3].Sku` in `errors`. Where should it appear?

<details><summary>Answer</summary>

Under the SKU field of Variant 4. Change the key to `variants.3.sku` and call `setError`. The error summary lists it and takes focus.

</details>

4. A creator in Pune schedules a Drop for 19:30. Which would you send: `"…T19:30"` or `"…T14:00:00.000Z"`?

<details><summary>Answer</summary>

The exact moment, `"…T14:00:00.000Z"`, which is 19:30 IST. A clock time with no zone makes the server guess. That is how Thursday's countdown showed 5 h 30 m.

</details>

5. A three-field "notify me" form on a Next.js page must work before JavaScript loads. React Hook Form or `useActionState`?

<details><summary>Answer</summary>

`useActionState` with a Server Function: the browser can send it before hydration, and three fields need no library.

</details>

## Key takeaways

1. **Decide who owns the value.** Controlled for screens that react to every key press; uncontrolled (React Hook Form) for big forms.
2. **Subscribe only to what you need:** `useWatch` and `useFormState` in small children, never `watch()` at the top for a preview.
3. **React 19 Actions** are ideal for small forms and Server Functions. Return the values, because React resets the form.
4. **One Zod schema, two types** (`z.input`, `z.output`), shared by all TypeScript code, plus test examples for the rest.
5. **The server has the final say.** Put ProblemDetails errors on fields; keep "now", database and permission rules there.
6. **Send exact moments and small money units**, never clock time text or decimals.
7. **Accessible errors:** labels, `aria-invalid`, `aria-describedby`, an error summary that takes focus, and no buttons disabled until correct.

## Next steps

- [Chapter 11 · Performance and concurrent rendering](#react-performance)
- [Chapter 13 · Accessibility, design systems and i18n](#react-a11y-design-system)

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
