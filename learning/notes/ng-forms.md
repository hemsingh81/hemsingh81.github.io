---
title: Chapter 8 · Enterprise forms: reactive forms and Signal Forms
track: Angular
date: 2026-12-01
summary: How QuickCart rebuilt a 60-field EU seller onboarding form with strongly typed reactive forms, debounced async validation, a locale-aware money input built on ControlValueAccessor and JSON-driven country sections, then moved it to Signal Forms, and how to choose between the three form systems.
---

An espresso machine costs 1,299 euros. One morning, a shop sells it for 1.30. The seller typed the right price, and the form showed no error. After this chapter you can build a form that understands what people really type. It checks at the right moment, loses no field, and you can say which of Angular's three form systems it needs.

## Learning objectives

After reading this page, you'll be able to:

- Choose between template-driven forms, reactive forms and Signal Forms
- Build a strongly typed reactive form
- Write sync, cross-field and async validators
- Connect your own input with `ControlValueAccessor`
- Avoid losing data from disabled fields

## In short

Big forms fail in simple ways. A value has the wrong type. A validator (check) runs on every key press. A disabled field silently disappears from the data sent to the server. QuickCart's sign-up form for EU sellers hit all of them on launch day. And a €1,299 espresso machine went on sale for €1.30.

This chapter rebuilds that form with:

- **strongly typed reactive forms**;
- proper **sync, cross-field and async validators**;
- a **`ControlValueAccessor` money input** that understands "1.299,00";
- **dynamic sections from JSON**;
- the same core form again in **Signal Forms**, stable in Angular 22.

It ends with a decision table, so you know which form system to use.

## Words you need

| Word | Simple meaning |
|---|---|
| Control | One object that holds a field's value and state |
| Validator | A function that checks a value |
| Sync / async | Runs at once / finishes later |
| Cross-field | A check that needs more than one field |
| Payload | The data sent to the server |
| Locale | Language and country formats, such as `de-DE` |
| Minor units | The smallest money unit, such as cents |
| Touched | The user entered the field and left it |
| Dirty | The user changed the value |
| Pending | A check is still running |
| Debounce | Wait for a pause before acting |
| Model | Your own object that holds the form data |
| Schema | The list of rules for that model |
| Onboarding | The sign-up steps for a new user or seller |

## The crisis

Everybody in this story does their job, and the sellers do everything right. That's the uncomfortable part.

### Year 3: QuickCart opens its marketplace in the EU

The espresso machine costs €1,299. For half an hour on launch day, QuickCart sells it for €1.30. Twenty-three shoppers notice before anyone at QuickCart does. Nobody wrote any harmful code. A German seller typed a price the way Germans write prices, and the form read it as if it were English.

QuickCart's EU launch is not only about shoppers. For the first time, **third-party sellers** (other companies) can list products: electronics shops in Munich, kitchen goods makers in Lyon, companies in Rotterdam that repair and resell. Before a seller can sell, they fill in the sign-up (onboarding) form.

Divya's requirements document lists seven sections and **60 fields**:

- **Store**: name, web address, categories, description.
- **Company**: legal name, country, legal form, registration number, "VAT registered?", VAT number, plus country-specific registration fields.
- **Registered address**.
- **Warehouses**: up to five addresses, or "we ship from our registered address".
- **Contacts and bank details**: account holder, IBAN, BIC.
- **First product**: title, price, stock.
- **Policies**: return window, terms acceptance.

Rohan builds it in two sprints (two-week work periods). It works on his machine, with his test data, in his locale (country settings). The component is 1,900 lines long. The form is built with a `FormBuilder` without types, so every value has the type `any`. The code looks like this:

```ts
// seller-onboarding.component.ts, launch version (abridged)
this.form = this.fb.group({
  storeName: ['', Validators.required],
  vatNumber: ['', Validators.pattern(/^DE\d{9}$/)], // "we'll add other countries later"
  price: [''], // a text box with a hand-written formatter
  // ...57 more
});

// One request per keystroke; each answer sets the error whenever it lands
this.form.get('storeName')!.valueChanges.subscribe(name =>
  this.http.get<{ taken: boolean }>(`/api/sellers/name-availability?name=${name}`)
    .subscribe(r => this.form.get('storeName')!.setErrors(r.taken ? { taken: true } : null)));

submit() {
  this.http.post('/api/sellers/onboarding', this.form.value).subscribe();
}
```

### Launch day

**09:00.** The EU marketplace opens. Sellers arrive by the hundred.

**09:14.** Vivek's API logs fill with 400 errors (bad request):

```text
The JSON value could not be converted to System.Decimal.
Path: $.firstProduct.price
```

The price box shows "1,299.00", and Rohan's own formatting code stores **exactly what it shows**: the string `"1,299.00"`. The API wants a number.

**09:40.** Rohan releases a quick fix: `price: parseFloat(this.form.value.price)`. The 400 errors stop. Everyone relaxes.

**11:20.** A seller in Munich lists an espresso machine. She types the price the way everyone in Germany writes it: **"1.299,00"**. `parseFloat` reads up to the first character it does not understand, the comma, and returns `1.299`. The product goes live at **€1.30**.

A seller in Lyon types **"1 299,00"**. `parseFloat` stops at the space: **€1.00**.

**11:52.** Twenty-three shoppers have bought a €1,299 espresso machine for €1.30. Anjali, the payments lead, spends the afternoon cancelling and refunding each order by hand. She uses an idempotency key (an ID that stops a double action) on every refund, so that nobody is also refunded twice.

**12:30.** Vivek writes in the channel. The endpoint that checks if a store name is free is receiving **41,000 requests an hour**: one for every key press, for every seller. Worse, the answers arrive in the wrong order.

A seller types "Elektro Haus Berlin". The answer for "Elektro Haus" (taken) arrives *last*. So the form tells her that her free name is taken. She gives up.

**14:05.** French sellers cannot submit at all. The VAT (EU sales tax) number pattern only accepts German numbers.

**15:30.** Seema, the CFO, finds **112** payout records with no country. The country field locks (becomes disabled) after the VAT number is checked, and `form.value` **leaves out disabled controls**. Nobody knew.

**18:00.** Divya reads the funnel (how many people finish each step): **1,840** sellers started the sign-up, and **312** finished. Seventeen percent.

"Our funnel," she says, "is a cliff." She means that most sellers fall away.

### The post-mortem

Pooja does not blame Rohan. "Every one of these bugs is the default behaviour of the tools we used. Forms without types let a string act as a price. A normal async validator runs on every key press. `form.value` drops disabled controls. The documents describe all this. We just never read them."

She writes the plan on the whiteboard:

1. **Types first.** Strongly typed reactive forms, so a price cannot be a string.
2. **A real money input** that understands every EU locale and gives whole cents.
3. **Async validation done right**: it waits for a pause, can be cancelled, and never blocks because of a network error.
4. **Country sections from configuration**, not `if (country === 'DE')`.
5. **Then** look seriously at Signal Forms, which became stable in Angular 22.

Meera asks her usual question. "What does it cost?"

"A week for the fixes. We move to Signal Forms section by section, without rewriting everything at once."

"And what happens at 3 a.m.?"

Rohan, quietly: "At 3 a.m., nobody lists an espresso machine for a euro."

That's this chapter.

## How it works in plain English

Every form has to answer one question first: where is the data while somebody is still typing?

> [!IMPORTANT]
> `form.value` leaves out disabled controls. Use `getRawValue()` when you need every value.

### Three ways to build a form

**In plain English:** a form must keep what the user typed somewhere. The three systems differ in where that place is: hidden in the template, in a separate object that you build, or in your own data.

"And where does the price live while the seller is typing it?" Vivek asks.

"In the paper, in a record next to it, or in your own data," Pooja says. "That's the whole difference between the three."

Think of a paper application form at a bank.

- **Template-driven forms** are like writing straight on the paper. The template *is* the form. Angular creates the controls for you from `ngModel` directives, out of sight. It is quick for a short form and hard to follow for a long one.
- **Reactive forms** are like a clerk who keeps an organised record of the form on the desk (the **control tree**). The clerk copies values between the record and the paper. You build the record in TypeScript, so you can test it and understand it. But the record and your own data model are two separate things that you must keep the same.
- **Signal Forms** work the other way round: *your data is the record*. You give Angular a signal that holds your model. It gives you back a tree of fields that **read and write that signal directly**. Validation and state are rules that you attach to parts of the model.

```mermaid
flowchart LR
  subgraph TD["Template-driven"]
    T1["Template with ngModel"] --> T2["Controls created<br/>by directives"]
  end
  subgraph RF["Reactive forms"]
    R1["Control tree<br/>built in TypeScript"] <--> R2["Template binds<br/>formControlName"]
    R1 -.->|"you copy values<br/>in and out"| R3["Your model"]
  end
  subgraph SF["Signal Forms"]
    S1["Your model<br/>in a signal"] <--> S2["Field tree<br/>from form"]
    S2 <--> S3["Template binds<br/>formField"]
  end
```

But a bank clerk copies the form once, at the end. A reactive form copies on **every key press**, in both directions. So a formatter that writes "1,299.00" back into the record changes what the record holds.

> **Limits:** all three systems can be used in one app, even on one page, but **not on one control**. Using `ngModel` and `formControlName` on the same input is deprecated (no longer recommended) and confusing. Choose one for each form.

### The control tree

**In plain English:** a reactive form is a tree of small boxes. Each box holds one answer, boxes sit inside group boxes, and every box reports its condition upwards.

**The everyday example:** a company's status report. If one team is late, its department is late, and the company report says "at risk". Nobody reads all 60 team reports. They read the top line.

Reactive forms are built from four classes. All of them extend `AbstractControl`, so they all have `value`, `status`, `errors`, `touched`, `dirty` and so on.

| Class | Holds | QuickCart example |
|---|---|---|
| `FormControl` | One value | Store name, IBAN, price |
| `FormGroup` | A fixed set of named controls | The company section |
| `FormArray` | An ordered list of controls | Up to five warehouse addresses |
| `FormRecord` | A group whose keys you only know at runtime | Categories loaded from the API; country-specific fields |

The sign-up form is a tree:

```text
form (FormGroup)
+-- store (FormGroup)
|   +-- name: FormControl<string>
|   |     + async "name taken" check
|   +-- slug: FormControl<string>
|   +-- categories: FormRecord<FormControl<boolean>>
+-- company (FormGroup)
|   |     + cross-field validator: VAT matches country
|   +-- country: FormControl<CountryCode | null>
|   +-- vatNumber: FormControl<string>
|   |     (disabled when not VAT registered)
|   +-- extra: FormRecord
|         (from JSON: DE register court, FR SIRET...)
+-- registeredAddress: FormGroup
+-- warehouses: FormArray<FormGroup>
|     (disabled when shipping from HQ)
+-- bank (FormGroup)
+-- firstProduct (FormGroup)
|   +-- priceMinor: FormControl<number | null>
|         via MoneyInput, in cents
+-- policies (FormGroup)
```

State moves **up**. If `iban` is invalid, `bank` is invalid, and so is `form`. If any control is pending (an async check is running), every parent above it is pending. If any control is dirty, the form is dirty. That is why "is the whole form valid?" is one property to read.

**Special cases:**

- **A group whose children are all disabled** is itself `DISABLED`. Then its `value` includes the disabled children, which is the opposite of the usual rule. Code that reads `value` sees fields appear and disappear as checkboxes change. This is another reason to use `getRawValue()`.
- **`FormArray` children are named by their position number.** Remove warehouse 1, and warehouse 2 becomes warehouse 1. Its control name, error IDs and server error paths all move. Track rows by the control object, as the template below does. Apply server errors after the removal, not before.
- **Pending is neither valid nor invalid.** A form that is only waiting for an async check reports `PENDING`. So `!form.invalid` is `true` while `form.valid` is `false`. Allow actions based on `valid` (or wait for the check, as `submit()` does), never on `!invalid`.

### Strongly typed reactive forms

Since Angular 14, reactive forms have **types**. `new FormControl('')` is a `FormControl<string | null>`, and `form.value.store.name` is a `string`, not `any`. That alone would have caught the price bug. You cannot put the string `"1,299.00"` into a `FormControl<number | null>` without a compiler error.

Two surprises are worth understanding, because both hurt QuickCart.

**Why `| null`?** Because by default, `control.reset()` sets a control back to `null`. To make `reset()` go back to the starting value instead, mark the control as non-nullable (it can never be `null`):

```ts
const name = new FormControl('', { nonNullable: true }); // FormControl<string>
name.reset(); // back to '', not null
```

**A real example:** the same price field, before and after.

| | Launch version | Typed version |
|---|---|---|
| Declared as | `price: ['']` | `priceMinor: fb.control<number \| null>(null)` |
| Type of the value | `any` | `number \| null` |
| `post(url, form.value)` with "1,299.00" in it | Compiles, ships, 400s | The string can't get in: the money input hands over 129900 |
| After `reset()` | `null`, silently | `null`, because the type says so |

Writing `{ nonNullable: true }` 60 times is boring. So use the **`NonNullableFormBuilder`** (or `inject(FormBuilder).nonNullable`), which applies it to every control it creates. When a control really can be empty, say so with a clear type: `fb.control<number | null>(null)`.

**Why is `form.value` a `Partial` (every field optional)?** Because **disabled controls are left out of `value`**. The type system is honestly telling you that any field may be missing. This is exactly the bug with 112 missing countries.

When you need everything, including disabled controls, use **`getRawValue()`**, which returns the full type with no optional fields.

> **Key idea:** `form.value` means "the values that the user can edit now". `form.getRawValue()` means "every value in the form". To build data for an API, you almost always want `getRawValue()`, followed by a clear mapping function (a function that converts it).

**`FormRecord`** is for groups whose keys are only known while the app runs. QuickCart's product categories come from the catalogue API (there are 40, and they change). So `categories` is a `FormRecord<FormControl<boolean>>`, and you add controls with `addControl`.

> **Limits:** types are only checked **when the code is compiled**. Suppose `form.patchValue(response as SellerDraft)` loads a draft from an old API version that stored prices as strings. A string goes into a `number` control while the app runs, and no compiler sees it. Check data where it enters (with a parse function or a schema) before it goes into the form.

**Special cases:**

- **`patchValue` and `setValue`.** `patchValue` silently ignores keys it does not know and skips missing ones. `setValue` throws an error if anything is missing or extra. Use `setValue` when you load a full saved draft. Then a difference between the API and the form shows up as a clear error.
- **`FormRecord` keys are not checked.** `categories.controls['tvs']` compiles with any key. Treat record keys as data from the API, not as names in code.

> **Watch out!** Template bindings like `formControlName="iban"` are **strings**, and the template type checker cannot check them. A spelling mistake fails only when the app runs. Binding the control object, `[formControl]="form.controls.bank.controls.iban"`, is checked, but it is long. Most teams use names for simple fields and object bindings for reusable child components.

### Validators: sync, cross-field and async

A **validator** is a function that looks at a control. It returns either `null` (valid) or an **errors object**, such as `{ iban: true }` or `{ minlength: { requiredLength: 3, actualLength: 1 } }`.

**Sync validators** (`ValidatorFn`) run at once on every value change. Angular includes `required`, `requiredTrue`, `email`, `min`, `max`, `minLength`, `maxLength` and `pattern`. You write the others, such as an IBAN checksum (a number test that finds typing mistakes).

**Cross-field validators** depend on more than one control: "the VAT number must start with the company's country code". They belong on the **group** that contains both controls. A validator on `vatNumber` alone cannot see `country` cleanly, and it does not run again when `country` changes. For example, the number starts with DE, and then the seller changes the country to France.

The error is stored on the group, so you show it next to the field that it is about.

**Conditional validation** ("VAT number is required *if* the seller is VAT registered") is cleanest in reactive forms with **enable and disable**. A disabled control skips validation completely. So you watch `vatRegistered` and call `vatNumber.disable()` or `vatNumber.enable()`. (Now you know why `getRawValue()` matters.)

**Async validators** (`AsyncValidatorFn`) return a `Promise` or `Observable` of errors. Use them for checks that only the server can answer, like "is this store name taken?". You need to know four facts:

1. **They only run when all sync validators pass.** There is no point asking the server about a name with one letter.
2. **While one is running, the control's status is `'PENDING'`**, and so is the status of every parent above it.
3. **When the value changes, Angular unsubscribes from the previous run.** This makes debouncing (waiting for a pause) possible.
4. **The Observable must complete (end).** If it never ends, the control stays pending for ever.

Fact 3 gives a simple pattern. Start the async validator with a short `timer`, then use `switchMap` to make the HTTP call:

```ts
return timer(400).pipe(switchMap(() => api.checkStoreName(name)), map(toErrors));
```

If the seller types another letter within 400 ms, Angular unsubscribes, the timer never finishes, and no request is sent. If a request is already on its way, unsubscribing cancels it. So an old answer can never replace a new one. This one pattern fixes both the 41,000 requests and the "Elektro Haus" order problem.

```mermaid
sequenceDiagram
  participant S as Seller
  participant C as storeName control
  participant V as Async validator
  participant API as Name API
  S->>C: types Elektro Haus
  C->>V: run, start a 400 ms timer
  S->>C: types B within 400 ms
  C->>V: unsubscribe old run, start a new timer
  S->>C: types erlin, then pauses
  V->>API: GET name-availability for Elektro Haus Berlin
  API-->>V: available
  V-->>C: null, status VALID
```

Sometimes "while typing" is simply the wrong moment. **`updateOn: 'blur'`** tells a control to update its value and run validators only when the user leaves the field (`'submit'` waits until the form is sent). QuickCart uses it for the VAT number. Nobody wants to see "invalid VAT number" after the second character.

**A real example:** a seller types the 19 characters of "Elektro Haus Berlin" at a steady speed, with one pause after "Elektro Haus".

| Version | Requests sent for one name |
|---|---|
| Launch: async validator, no debounce | 19, one per keystroke |
| `timer(400)` plus `switchMap` | 2: "Elektro Haus" during the pause, then the full name |

Multiply 19 by every name that hundreds of sellers try, plus every backspace, and 41,000 requests an hour is no longer surprising.

> **Limits:** validation in the browser is only for **user experience**, never the final decision. A script can send data straight to the API, and a name that was free at 12:00:00 can be taken at 12:00:01. The server checks everything again when the form is sent.

**Special cases:**

- **Errors disappear when sync validators fail.** Delete the name down to two characters, and `storeNameTaken` disappears and `minlength` appears. Async validators do not run at all then.
- **"Fail open" (allow on error) hides outages.** `catchError(() => of(null))` lets sellers continue when the name API is down, but nothing on the page says so. Count these failures in your monitoring. If not, you will learn about the outage from duplicate store names.
- **`setErrors` does not last.** Errors that you set by hand (like server errors) are replaced the next time validators run. That is what you want after the user edits the field. It is a surprise if something else starts validation first.

> **Small test:** with the 400 ms timer, a seller types "Elektro Haus", pauses for 600 ms, then types " Berlin" without a pause. The request for "Elektro Haus" is still on its way when she presses the space bar. How many requests reach the API, and can the "taken" answer for "Elektro Haus" ever appear?

<details><summary>Answer</summary>

Two requests are **sent**: one during the pause and one for the full name. The first is cancelled when the space bar changes the value, because Angular unsubscribes from the previous validator run and `switchMap` stops the HTTP request.

Its answer cannot be used, so "taken" never appears. (The server may still process the cancelled request. Cancelling stops the browser from waiting, not the server from working.)

</details>

### Showing errors without shouting

Checking is half of the job, and *showing* the result is the other half. Simran, QuickCart's UX designer and accessibility expert, set three rules after launch day:

- **Do not show an error before the user has had a chance.** Show the error of a field after it is **touched** (the user entered it and left it). Or show it after a **submit attempt**. Never show it when the page loads.
- **One message for each field, in simple words, next to the field.** Link it with `aria-describedby` and mark the field with `aria-invalid`, so screen readers say it.
- **On submit, show a list of errors at the top** with every problem. Each one moves the cursor to its field. Long forms cannot be used without this.

**The everyday example:** a good driving teacher does not shout "wrong!" while you are still reaching for the gear stick. They let you finish the action, then tell you one thing clearly and point at it. An error at page load is like shouting before the engine starts.

**A real example:** the sign-up page, just opened. The first new design showed 31 red messages before the seller pressed a key. With the touch-or-submit rule, the seller sees none. She tabs out of an empty store name and sees one ("This field is required."). She presses Submit with four wrong fields and sees a list of four at the top, with the cursor on it. Each item is a button that jumps to its field.

> **Limits:** "touched" means **entered and then left**. A required field that the seller never visits is never touched, so it shows nothing until submit. That is why you need `markAllAsTouched()` on submit and the list of errors. Without them, a seller can press Submit and see no reason why nothing happened.

**Special cases:**

- **Async results while the user is in the field.** "Checking…" and then "That name is taken" should be read aloud, so the status line uses `role="status"`. A silent change does not help anyone who uses a screen reader.
- **Errors on hidden or disabled fields** should never appear in the list. `collectErrors` skips disabled controls for exactly this reason.

[Chapter 13](#ng-a11y-i18n) covers accessibility in detail. The production code below has a reusable `FieldErrors` component that follows these rules.

### The unified events stream

Every control has an **`events`** Observable that reports *everything* that happens to it in one stream. The angular.dev reactive forms guide lists six types of event.

"I want to know when a seller *leaves* a field," Rohan says. "`valueChanges` doesn't tell me."

"No value has changed, so it has nothing to say," Pooja says. "Look at the fourth row."

| Event | Fires when | Property |
|---|---|---|
| `ValueChangeEvent` | The value changes | `value` |
| `StatusChangeEvent` | Status changes (`VALID`, `INVALID`, `PENDING`, `DISABLED`) | `status` |
| `PristineChangeEvent` | It becomes dirty, or pristine again | `pristine` |
| `TouchedChangeEvent` | It's touched or untouched | `touched` |
| `FormSubmittedEvent` | The form is submitted | |
| `FormResetEvent` | The form is reset | |

Each event also has a `source`: the control that caused it. For example, it tells you that the IBAN was touched, and not the store name. Events from children reach their parents, so one subscription on the top form sees everything. This is how you build a **dirty signal** for the unsaved changes guard from [Chapter 7](#ng-routing):

```ts
protected readonly dirty = toSignal(
  this.form.events.pipe(
    filter((e): e is PristineChangeEvent => e instanceof PristineChangeEvent),
    map((e) => !e.pristine),
  ),
  { initialValue: false },
);
```

**The everyday example:** one security camera screen for the whole building, not a separate screen for each door. One subscription at the top sees every door, and the `source` tells you which door.

**Special cases:**

- **`emitEvent: false` means silence.** `patchValue(draft, { emitEvent: false })` sends no events, so every signal built from `events` keeps its old value. If a template depends on those signals, do not switch events off, or update the signals yourself.
- **Events going up means many events.** A form with 60 fields sends a value event at the top for every key press anywhere. Filter by event type (and by `source` when needed) before you do anything expensive.

> **Old vs new:** Before `events`, you subscribed to `valueChanges` and `statusChanges` separately, and there was no stream at all for touched or pristine (unchanged) changes. People changed `markAsTouched` or checked in `ngDoCheck`. Do not do this.

### Reactive forms in a zoneless app

New Angular apps are zoneless (they do not use Zone.js; the default since v21), and components use OnPush by default in v22. Change detection runs when a signal read by a template changes, when a template or host listener runs, or when something calls `markForCheck`.

Reactive forms are older than all of this, and that has one effect:

> **Watch out!** `setValue()`, `patchValue()` and other changes made by code **do not start change detection by themselves**. The input box still updates (the value accessor writes to the page directly). But anything *else* in the template that reads form state, like `@if (form.invalid)` or an error message, may not update. The angular.dev guide says this about `FormArray.push()` too.

It usually works by luck, because most changes come from typing (a template listener) or clicking (another listener). It fails for changes that come from outside: the answer of an async validator, a `patchValue` after an HTTP load, or a value set by a timer. There are two fixes:

- **Build signals from `events`** (like the dirty signal above) and read those in the template. QuickCart does this everywhere.
- Or call `ChangeDetectorRef.markForCheck()` after changes made by code.

**A real example:** a seller opens a saved draft. The component calls `form.patchValue(draft)` after an HTTP load. But `@if (form.invalid)` above the Submit button keeps showing "Complete the required fields", although the draft is complete. Nothing in the template fired, so nothing ran again. Changing that check to a signal built from `events` fixes it, with no `markForCheck`.

> **Limits:** this problem only affects what the **template** reads. The form's own state is always correct, so `form.valid` read in `submit()` is up to date. Only the picture on screen can be late.

Signal Forms don't have this problem: their state *is* signals.

### `ControlValueAccessor`: teaching Angular to talk to your widget

Angular knows how to connect a form control to `<input>`, `<select>` and `<textarea>`. It does not know how to connect one to your own money input. A **`ControlValueAccessor`** (CVA) is the adapter. It is a small interface that your component implements, so that `formControlName="priceMinor"` works on it exactly as on a normal input.

Think of it as a **translator** between two people who speak different languages. The form control speaks "number of cents". The text box speaks "what the person typed". The CVA translates in both directions.

But a translator only passes words on. A CVA must also **remember** things: what the user is half-way through typing, and whether the last try could not be read. Most CVA bugs are in this private state.

```mermaid
sequenceDiagram
  participant FC as FormControl priceMinor
  participant CVA as MoneyInput
  participant DOM as Text box
  FC->>CVA: writeValue 129900
  CVA->>DOM: show 1.299,00 for de-DE
  DOM->>CVA: user types 1.499,00
  CVA->>FC: onChange 149900
  DOM->>CVA: blur
  CVA->>FC: onTouched
  FC->>CVA: setDisabledState true
  CVA->>DOM: disable the text box
```

The four methods:

| Method | Direction | What you do |
|---|---|---|
| `writeValue(value)` | Form to view | Show the value. Called at the start, and by `setValue`, `patchValue` and `reset`. Do not call `onChange` here. |
| `registerOnChange(fn)` | View to form | Store `fn`; call it whenever the user changes the value. |
| `registerOnTouched(fn)` | View to form | Store `fn`; call it on blur. |
| `setDisabledState(isDisabled)` | Form to view | Disable or enable your inner element. |

You register the component as a value accessor with a provider (a recipe for dependency injection):

```ts
providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MoneyInput), multi: true }],
```

- `NG_VALUE_ACCESSOR` is the token that form directives look for on the element.
- `useExisting` says "the accessor is this component object itself".
- `multi: true` is used because several accessors can be registered on one element, and Angular picks the right one.
- `forwardRef` is used because the class is named inside its own decorator, before the class is fully defined. It delays the lookup until it is needed.

**Special cases:**

- **`writeValue(null)`** arrives on `reset()`. Handle `null` on purpose, or the box shows "null" or "NaN".
- **`setDisabledState` is always called** when the control is set up, even when it is enabled (the default since v15). Do not treat the first call as a user action.
- **If you forget `multi: true`**, `NG_VALUE_ACCESSOR` becomes a single value, not the list that the form directives expect, and the control does not connect. Copy the provider shape exactly.

A CVA can also implement the **`Validator`** interface (registered with `NG_VALIDATORS` in the same way). Then it reports errors that only it can find. MoneyInput uses this for "I could not read that amount". The model receives `null`, never wrong data, and the control gets a `moneyFormat` error. For example, a German seller types "1,299". The seller gets a question, and the shop doesn't get a machine for 1.30.

> **Limits:** a CVA translates **values**. It does not decide whether the whole form is **valid**, and it does not own the field's label. Required, min and max stay on the control. The `<label>` and error message stay with the page. So the same input works on any form.

> **Small test:** an early `MoneyInput` "cleaned up" values by calling `onChange` inside `writeValue`. Sellers start to complain that a saved draft warns "You have unsaved changes" as soon as it opens. Why?

<details><summary>Answer</summary>

Calling `onChange` tells the form that the **user** changed the value. In `writeValue`, that happens during loading. So the control is marked dirty before anyone has typed.

The dirty signal becomes true, and the unsaved changes guard runs on an unchanged draft. `writeValue` must only update the display. Clean up values in the mapping function or on the server.

</details>

### Parsing money with `Intl.NumberFormat`

The browser's `Intl.NumberFormat` can **format** a number for any locale, but it cannot **parse** (read) one. The trick is to ask it how it formats a known number, and learn the locale's separators from the answer:

```ts
new Intl.NumberFormat('de-DE').formatToParts(1234567.89);
// [ {type:'integer', value:'1'}, {type:'group', value:'.'}, ... {type:'decimal', value:','}, ... ]
```

Now you know that in `de-DE`, the **group** separator (between thousands) is `.` and the **decimal** separator is `,`. In `fr-FR`, the group separator is a narrow space that does not break across lines, and the decimal is `,`.

In `en-IE`, they are `,` and `.`. So parsing means: remove spaces, remove group separators, change the decimal separator to a dot, and check that what is left is a number.

Three more rules turn "parsing" into "handling money":

1. **Store whole minor units** (cents). `0.1 + 0.2` is `0.30000000000000004` in JavaScript. `10 + 20` is `30`. QuickCart's API takes `{ amountMinor: 129900, currency: 'EUR' }`.
2. **Ask the currency how many decimals it has.** `resolvedOptions().maximumFractionDigits` is 2 for EUR and 0 for JPY. Asian and Pacific (APAC) countries are coming.
3. **Handle the clear unclear case.** A German seller who types "1299.00" almost certainly means 1.299,00, not 129.900. If there is no decimal separator of this locale, and the *last* separator has one or two digits after it, treat it as a decimal point.

**A real example:** what `parseMoneyOrNull` (in the production code) returns for EUR.

| Locale | Typed | Minor units | Why |
|---|---|---|---|
| `de-DE` | 1.299,00 | 129900 | `,` is the decimal separator |
| `de-DE` | 1299.00 | 129900 | A single `.` with two digits after it: a decimal point |
| `de-DE` | 1.299 | 129900 | Three digits after the `.`: a group separator |
| `fr-FR` | 1 299,00 | 129900 | Spaces of every kind are removed first |
| `en-IE` | 1,29 | 129 | Two digits after: read as €1.29 |
| `de-DE` | 1,299 | not a number | Three digits after the decimal `,`: `moneyFormat` error |

That last row is correct by design. A German seller with an English habit is asked to check, and the product is not silently listed at €1.30. The row before it shows the price of the rule: an Irish seller who means €129 and types "1,29" gets €1.29.

The `min` validator does not catch that. That is why the field shows the parsed amount back when the user leaves it.

> **Limits:** no parser can read a person's mind. The unclear-case rule, the maximum limit and reformatting when the user leaves the field work together. None is enough alone. Also, the **browser** parses only for display. The API still receives whole minor units and rejects anything else ([Fintech · Money in code: integer minor units and decimal](#fin-ledger/h-money-in-code-integer-minor-units-and-decimal)).

**Special cases:**

- **Currencies with no decimals.** For JPY, `fractionDigits` is 0, so every separator is read as grouping. "1,299" is 1,299 yen, and "12.5" becomes 125 yen, not an error. If decimals in yen prices are a real risk, reject a separator followed by fewer than three digits.
- **Pasting with a symbol.** "EUR 1.299,00" or "1.299,00 €" are read correctly, because symbols and letters are removed before splitting.
- **Swiss apostrophes.** `de-CH` groups with `'` or `’`. Both are in the list of separators, so "1’299.00" works.

> **Try this yourself:** In your browser console, run `new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).formatToParts(1299)` and look at the `group` part. Copy it into a string and check its character code. It is not a normal space. That is why simple parsing with `replace(' ', '')` fails for French sellers.

### Dynamic forms from JSON

A German seller of electronics needs fields that a French seller does not, and the other way round. Writing `@if (country === 'DE')` for every country and field stops working after three countries. QuickCart's answer: the API sends a **field configuration** for each country, and a small renderer turns it into controls.

```mermaid
flowchart LR
  C["Seller picks<br/>a country"] --> API["GET onboarding-fields<br/>for that country"]
  API --> CFG["Field config<br/>JSON array"]
  CFG --> R["Renderer builds<br/>FormRecord controls"]
  R --> UI["Template renders<br/>each field by type"]
  UI --> SUB["Values go to<br/>company.extra"]
```

The config uses a **closed vocabulary** (a fixed list): field types (`text`, `number`, `select`, `checkbox`) and validators (`required`, `pattern`, `maxLength`, `min`, `max`) that the renderer understands. The config never contains code. For example, it can say "text, required, at most 20 characters", and nothing more. There are two costs, to be honest:

- **You lose compile-time types** for those fields. The values are `string | number | boolean | null`, and the server must check them (it must do that anyway).
- **Do not make the whole form dynamic.** The 50 fields that every seller has stay typed and written by hand. Only the parts that really differ by country come from config.

**The everyday example:** a restaurant's printed menu with a seasonal extra page. The menu (the 50 fixed fields) is designed, checked and printed once. The extra page (country fields) changes often, but only uses dishes that the kitchen already knows how to cook: the closed list.

**A real example:** a seller chooses **DE** and gets three extra fields: register number, register court and WEEE number (an electronic waste registration). She fills them in, then sees that her company is registered in France and switches to **FR**. The renderer removes the three German controls and adds one SIRET (French company number) field. Her German answers are gone. That is correct (they do not apply) but surprising. So tell her ("Country-specific answers were cleared"), and do not remove them silently.

> **Limits:** "config never contains code" includes regular expressions too. A `pattern` is code for a regular expression engine, and a badly written one can freeze the tab on long input. Patterns come only from your own API and are reviewed like code. The server applies the same rules.

**Special cases:**

- **Config and form no longer match.** If the config gets a new field during a session, the seller's form does not have it. Give the config a version number. Then the server can reject a form made with an old version, with a clear message.
- **A field key that is the same** as a fixed field name goes into `company.extra`, so it cannot replace `company.country`. Keeping dynamic values in their own `FormRecord` makes this safe.

### Dirty tracking and leaving the page

"Twenty minutes in one form?" Divya says. "I know how that can end. I still have that mouse."

The sign-up form takes 15 to 25 minutes to fill in. Losing it because of a Back press would be Divya's problem from [Chapter 7](#ng-routing) again. The pattern is the same:

- the component provides `hasUnsavedChanges()` from a dirty signal;
- the route has `canDeactivate: [unsavedChangesGuard]`;
- a `beforeunload` listener covers refresh and closing the tab;
- after a successful submit, you call `markAsPristine()` (or `reset(value)`), so the guard lets the user leave.

> **Limits:** `beforeunload` is a request, not a promise. Browsers show their own general text, not yours. Mobile browsers may skip the question completely when a tab is closed or thrown away. Only a saved draft survives a crashed phone. [Chapter 7](#ng-routing/h-thursday-16-05-divya-s-back-button) learned this the hard way.

### Signal Forms: model first

**Signal Forms** are stable in Angular 22 (they need v21 or later) and are in `@angular/forms/signals`. The main idea fits in three points:

```ts
readonly model = signal<SellerOnboardingModel>(emptyOnboarding());
readonly f = form(this.model, (s) => { required(s.store.name, { message: 'Choose a store name.' }); });
// template: <input [formField]="f.store.name" />
```

1. **Your model is a signal that you own.** There is no separate control tree and no copying of values in and out.
2. **`form(model, schema)` returns a field tree** with the same shape as the model: `f.store.name`, `f.warehouses[0].city`. Writing to a field writes to the model signal. Changing the model updates the fields.
3. **You can call each field to get its state.** `f.store.name()` gives you `.value()`, `.valid()`, `.invalid()`, `.errors()` and `.pending()`. It also gives `.touched()`, `.dirty()`, `.disabled()`, `.hidden()` and `.readonly()`. All are signals. You also get `.markAsTouched()` and `.reset()`. The root adds `.submitting()` and `.errorSummary()`.

**The everyday example:** one shared online document, not copies sent by email. With reactive forms, you keep an "official copy" (the control tree) and your own copy (the model), and someone must keep them the same. With Signal Forms, everyone edits the same document, and the rules are notes attached to paragraphs.

The **schema function** is where the rules are. It receives a "path" to every part of the model, and you attach rules to paths:

- **Validators**: `required`, `email`, `min`, `max`, `minLength`, `maxLength`, `pattern`. Each takes `{ message, when? }`. `when` makes the rule apply only sometimes, and its function gets helpers such as `valueOf(path)` to read other fields.
- **Your own validation**: `validate(path, ctx => ...)` returns `{ kind, message }` or `null`. Inside it, `value()` is the value of the field (a signal), and `valueOf(otherPath)` reads any other field. So **cross-field validation is just a normal validator**. `validateTree` is for errors that you want to put on a child field.
- **Async validation**: `validateHttp(path, { request, onSuccess, onError })` builds an HTTP request from the value (return `undefined` to skip). It turns the response into an error or `null`. It has a `debounce` option, and the field is `pending()` while it runs. `validateAsync` is the general form for resources that do not use HTTP.
- **Schema libraries**: `validateStandardSchema(path, zodSchema)` connects Zod, Valibot or any Standard Schema library.
- **Availability**: `disabled`, `hidden` and `readonly`, with an optional `when`. Disabled, hidden and readonly fields skip validation and do not count for the form's valid, touched or dirty state, **but their values stay in your model**. No more surprises that need `getRawValue()`.
- **Reuse**: `schema<Address>(...)` defines a reusable schema. `apply(path, schema)` applies it to one part of the model. `applyEach(path, schema)` applies it to every item in an array. `applyWhen` and `applyWhenValue` apply rules only under a condition.
- **Timing**: `debounce(path, 300)` or `debounce(path, 'blur')` delays writing changes from the screen into the model.

**Submitting** is built in. Call `submit(form, ...)` with your action (check the submission guide for the exact signature in your version). Or pass a `submission: { action }` option to `form()` and put `[formRoot]` on the `<form>` element. In both ways, Angular does the routine work for you:

- it marks fields as touched, so errors appear;
- it skips the action if the form is invalid;
- it tracks `submitting()`;
- it lets the action **return server errors linked to fields** with a `fieldTree` property.

`[formRoot]` (the `FormRoot` directive) also adds `novalidate` and stops the browser's default submit. For example, a store name was taken one minute ago. The server's answer now appears next to that field, not somewhere at the bottom.

> **Watch out!** By default, async validators that are still running **do not block** submitting in Signal Forms. The submission guide describes an `ignoreValidators` option (`'pending'` by default, `'none'` to make running validators block). Decide this on purpose, and make the server check again anything async anyway.

**Custom controls** (your own input components) implement **`FormValueControl<T>`**. This is a component with a `value = model<T>()`. If you want, it also has inputs such as `disabled`, `readonly`, `hidden`, `invalid`, `errors` and `touched`. It can have a `touch` output that you send when the user leaves. Angular binds them with the same `[formField]` directive. The guide for custom controls says these also work with reactive and template-driven forms with no extra code. Do not implement both `ControlValueAccessor` and `FormValueControl` on one component.

**Migration** (moving over) does not need to happen all at once. `@angular/forms/signals/compat` has two bridges:

- **`compatForm`**: a new signal form whose model contains existing `FormControl` or `FormGroup` objects. So you can keep a well-tested reactive control inside a new signal form.
- **`SignalFormControl`**: a signal forms field that you put *inside* an existing reactive `FormGroup`, bound in the template with `[formField]="control.fieldTree"`. Updates go in both directions.

```mermaid
flowchart TB
  subgraph OLD["Existing reactive form"]
    G["FormGroup"] --> SFC["SignalFormControl<br/>migrated leaf field"]
    G --> FC1["FormControl<br/>not migrated yet"]
  end
  subgraph NEW["New signal form"]
    M["Model signal"] --> CF["compatForm"]
    CF --> FC2["Reused FormControl<br/>inside the model"]
  end
  OLD -.->|"section by section"| NEW
```

> **Limits:** "the model is always complete" has a second side. Hidden and disabled fields keep their values, so the mapping function must still decide what to send. Suppose a seller entered two warehouses and then hid them by ticking "ships from our registered address". They are still in the model, and the mapping must send an empty list.

**Special cases:**

- **Debounced fields are behind.** With `debounce(path, 'blur')`, the model does not see typing until the user leaves the field. Code that reads the model during typing sees the old value, and that is intended.
- **Differences between versions.** Option names in this area have changed between releases. Write examples in your codebase for the version you run, and read the guide again when you upgrade.

> **Small test:** in the Signal Forms version, a seller adds two warehouses, then ticks "We ship from our registered address". The warehouse fields disappear. What is in `model().warehouses`, do they count for form validity, and what should the API receive?

<details><summary>Answer</summary>

The model still holds both warehouses, because hidden fields keep their values. Because `hidden` applies, their rules are skipped and they do not affect form validity. The API should receive `warehouses: []`. So the mapping function checks `shipsFromRegisteredAddress` before it copies them, exactly as `toOnboardingRequest` does in the reactive version.

</details>

> **Key idea:** In Signal Forms, the question "what is the form's value?" goes away. The value is your model signal, always complete and always typed, including disabled and hidden fields. The form is only rules and state *about* your data.

### Long forms that must not lose work

A form with hundreds of fields has two big risks: losing work, and feeling slow.

**The everyday analogy:** a long exam booklet. You hand in each part, so a spilt drink can't destroy the whole exam.

Design it like this:

1. **Split into sections**, each with its own form group or small component. Show progress.
2. **Save a draft on the server** after each section, and when the user pauses. A closed browser then costs little.
3. **Give the draft a version** of the form's shape. The form will change while old drafts still exist, so decide how to upgrade them.
4. **Run heavy checks later.** Use `updateOn: 'blur'` (when the user leaves a field) instead of each key.
5. **Check everything again on the server** at submit. The browser's checks only help the user.

```typescript
policyNumber = new FormControl('', {
  nonNullable: true,
  validators: [Validators.required],
  updateOn: 'blur',
});
```

Also guard against two tabs editing one draft: send the draft's version with each save.

Be careful with drafts in browser storage on shared computers, because they can hold private data.

**The mistake:** one giant component with every field and every check, saved only at the final button.

## Modern vs legacy, and the trade-offs

One thing before the tables: a form that works is worth more than a form that is new.

### Untyped vs typed reactive forms

| | Untyped (before v14, or `UntypedFormGroup`) | Typed |
|---|---|---|
| `form.value.price` | `any` | `number \| null` |
| Typos in `form.get('pirce')` | Runtime `null` | Still runtime (string paths), but `form.controls.price` is checked |
| Reset behaviour | `null` | `null`, or the initial value with `nonNullable` |
| Migration | | `ng update` turned old forms into `Untyped*` classes; remove the prefix one form at a time |

- **Why:** the compiler finds "price is a string" before a seller does.
- **When to use:** always, for new reactive forms.
- **When NOT to use:** never. At most, keep `Untyped*` while you move over.
- **Pros:** safer mapping of data, better code suggestions, and code changes that do not silently break things.
- **Cons:** some types become long (`FormGroup<{ ... }>`), and string names in templates are still not checked.

### Template-driven vs reactive vs Signal Forms

| | Template-driven | Reactive | Signal Forms |
|---|---|---|---|
| Where the real data is | Directives in the template | A control tree in TypeScript | Your model signal |
| Typing | Weak | Strong (since v14) | Strong, from the model type |
| Value includes disabled fields | No | No (`getRawValue()` does) | Yes, the model is always complete |
| Validation | Directives (`required`, `minlength`) | Validator functions | Schema rules with `{ message, when }` |
| Async validation | Custom directive | `AsyncValidatorFn`, debounce by hand | `validateHttp` with a `debounce` option |
| Cross-field | Difficult | Group validators | Normal `validate` with `valueOf` |
| Dynamic arrays | Difficult | `FormArray` | Arrays in the model plus `applyEach` |
| Zoneless | Works | Changes made by code need care | Built in, it is all signals |
| Custom controls | `ControlValueAccessor` | `ControlValueAccessor` | `FormValueControl` (also works in the other two) |
| Submission | Manual | Manual | `submit()` with server errors mapped to fields |
| How mature the tools are | Very mature | Very mature, very many libraries | New (stable in v22); fewer examples from other people |

"So we have a new system," Seema says. "Do we rebuild all our forms now? Who pays for that?"

"Nobody has to," you say. "New forms start with Signal Forms. The old ones move when we change them anyway."

- **Template-driven. Why:** the least code for tiny forms. **When:** a newsletter box, a search field, a dialog with two fields. **When NOT:** anything with dynamic sections, cross-field rules or more than about ten fields. **Cons:** directives create the form model later (asynchronously), so it is not ready when your class first runs, and it is hard to unit test.
- **Reactive. Why:** clear, testable, mature, and your existing code already uses it. **When:** existing apps, teams that know it, forms that use a lot of RxJS (value streams feeding other streams). **When NOT:** new features built around signals, where you would convert every value into a signal. **Cons:** the value and your model become different, disabled controls disappear from `value`, and zoneless needs care.
- **Signal Forms. Why:** the model comes first, they use signals, and async validation, submitting and server errors are built in. **When:** new forms in Angular 22 apps, especially zoneless apps that use many signals. **When NOT:** when your team, or a library you depend on, uses many reactive forms APIs and the form works. Move it when you next change it, with the compat bridges. **Cons:** they are newer, so check the guide for your exact version. The patterns and libraries around them are still changing.

### `ControlValueAccessor` vs `FormValueControl`

- **CVA. Why:** every Angular component library uses it to work with forms today. **Pros:** works with template-driven and reactive forms, and everyone understands it. **Cons:** four callback methods, a `forwardRef` provider, and you manage internal state and change detection yourself.
- **`FormValueControl`. Why:** a `model()` plus a few inputs, nothing else. **Pros:** much less code, built on signals, and the guide says it also works with reactive and template-driven forms. **Cons:** it needs a recent Angular, and authors of libraries that support older versions will keep shipping CVAs for some time.

### Static vs dynamic forms

"If the whole form came from JSON, I could change every field myself," Divya says.

"And nobody would see a wrong one before it runs," Pooja says. "Let's do that only where the countries really differ."

- **Why dynamic:** fields that differ by country, product type or customer, and that change faster than you release.
- **When NOT:** for the stable core of the form. Dynamic forms give flexibility, but you lose compile-time safety and the code is harder to read.
- **Pros:** the product and legal teams can change fields without a frontend release.
- **Cons:** types are only checked while running, you must maintain a renderer, and the server must check the config.

> **Small test:** choose the form system for each:
> (a) the newsletter box at the bottom of the Storefront,
> (b) Admin's refund form, which is reactive, typed, two years old and working,
> (c) a new returns request form in several steps, built this quarter,
> (d) a form for product attributes, whose fields depend on the category and change monthly.

<details><summary>Answer</summary>

(a) Template-driven, or a single control: two fields do not need a tree. (b) Keep it reactive and typed. Move to Signal Forms only when you next change it, with the compat bridges. (c) Signal Forms: it is new, built around signals, with built-in submitting and server errors. (d) A typed core plus a dynamic section from a fixed list of field types.

In Signal Forms, the dynamic part is an array or record in the model with `applyEach` rules.

</details>

### Compared with other frameworks

The popular React choices (React Hook Form, TanStack Form) keep form state outside React's drawing cycle and check it with schema libraries such as Zod. This is close to the idea of Signal Forms: a model plus a schema.

Vue's VeeValidate and Svelte's superforms also start from a schema. Angular is different because forms are **part of the framework**, with official rules for custom controls and now signals everywhere.

> **How to choose:**
>
> - New form in an Angular 22 app? Use **Signal Forms.**
> - Existing reactive form that works? **Keep it typed, fix it, and move it section by section with the compat bridges when you next change it.**
> - A box with two fields? **Template-driven is fine.**
>
> Whatever you choose, use these things. Whole-number money and a real money input. Async checks that wait for a pause and can be cancelled. `getRawValue()` or values from the model. Errors shown after touch. And a server that checks everything again.

## The production code

> [!TIP]
> Keep the rules in pure functions with no Angular code. Forms and tests can then share them.

This is the rebuilt sign-up form. First, the complete reactive version that was released the week after launch. Then the money input, then the dynamic country sections.

Finally, the same core form in Signal Forms, which QuickCart now uses for new forms. All code is Angular 22: standalone, `inject()`, signal inputs, the `host` property and built-in control flow, with the file names from v20 (`money-input.ts`; older projects use `.component.ts`).

### Shared domain types and pure validation

**src/app/sellers/onboarding/seller-onboarding.model.ts**

```ts
export const EU_COUNTRIES = ['DE', 'FR', 'NL', 'IT', 'ES'] as const;
export type CountryCode = (typeof EU_COUNTRIES)[number];

/** Money always travels as integer minor units plus an ISO 4217 currency. Never as a string. */
export interface Money {
  readonly amountMinor: number;
  readonly currency: string;
}

export interface Address {
  readonly line1: string;
  readonly line2: string;
  readonly postalCode: string;
  readonly city: string;
  readonly country: CountryCode;
}

export type DynamicValue = string | number | boolean | null;

/** The payload Vivek's API accepts. */
export interface SellerOnboardingRequest {
  readonly store: { name: string; slug: string; categories: string[]; description: string };
  readonly company: {
    legalName: string;
    country: CountryCode;
    registrationNumber: string;
    vatNumber: string | null;
    extra: Record<string, DynamicValue>;
  };
  readonly registeredAddress: Address;
  /** Empty means "ships from the registered address". */
  readonly warehouses: Address[];
  readonly bank: { accountHolder: string; iban: string; bic: string };
  readonly firstProduct: { title: string; price: Money; stock: number };
  readonly policies: { returnWindowDays: number; acceptedTerms: boolean };
}

export interface NameAvailability {
  readonly available: boolean;
  readonly suggestion?: string;
}
```

**src/app/sellers/onboarding/eu-rules.ts**

These are pure functions with no Angular code. So reactive forms, Signal Forms and unit tests all use the same code.

```ts
import { CountryCode } from './seller-onboarding.model';

// Illustrative format checks. The real check is the EU's VIES service, called by the server.
const VAT_FORMATS: Record<CountryCode, RegExp> = {
  DE: /^DE\d{9}$/,
  FR: /^FR[0-9A-HJ-NP-Z]{2}\d{9}$/,
  NL: /^NL\d{9}B\d{2}$/,
  IT: /^IT\d{11}$/,
  ES: /^ES[0-9A-Z]\d{7}[0-9A-Z]$/,
};

const IBAN_LENGTHS: Record<string, number> = {
  DE: 22, FR: 27, NL: 18, IT: 27, ES: 24, AT: 20, BE: 16, IE: 22, PT: 25,
};

export const BIC_PATTERN = /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/i;

export function normalizeVat(raw: string): string {
  return raw.toUpperCase().replace(/[\s.-]/g, '');
}

export type VatProblem = 'countryMismatch' | 'format' | null;

export function checkVat(raw: string, country: CountryCode): VatProblem {
  const vat = normalizeVat(raw);
  if (!vat.startsWith(country)) {
    return 'countryMismatch';
  }
  return VAT_FORMATS[country].test(vat) ? null : 'format';
}

export function normalizeIban(raw: string): string {
  return raw.toUpperCase().replace(/\s/g, '');
}

/** ISO 13616 mod-97 check: move the first four characters to the end, letters to numbers. */
export function isValidIban(raw: string): boolean {
  const iban = normalizeIban(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) {
    return false;
  }
  const expectedLength = IBAN_LENGTHS[iban.slice(0, 2)];
  if (expectedLength !== undefined && iban.length !== expectedLength) {
    return false;
  }
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const digits = char >= 'A' && char <= 'Z' ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of digits) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}
```

> **Try this yourself:** `isValidIban('DE89 3704 0044 0532 0130 00')` is `true`. It is the standard example IBAN used in documents. Change any one digit and it becomes `false`. This is the purpose of a checksum: it finds typing mistakes before money goes to the wrong account.

> **Limits:** a checksum finds **typing mistakes**, not **fraud**. A perfectly valid IBAN can belong to the wrong person. So payments to a new account still go through the bank's name check, or a small test payment on the server side.

### Reactive validators

**src/app/sellers/onboarding/seller-validators.ts**

```ts
import { inject } from '@angular/core';
import { AbstractControl, AsyncValidatorFn, ValidationErrors, ValidatorFn } from '@angular/forms';
import { catchError, map, of, switchMap, timer } from 'rxjs';
import { checkVat, isValidIban } from './eu-rules';
import { CountryCode } from './seller-onboarding.model';
import { SellerApi } from './seller-api';

/** Leaves emptiness to Validators.required, so each field reports one problem at a time. */
export const ibanValidator: ValidatorFn = (control) => {
  const value = (control.value as string | null) ?? '';
  return value === '' || isValidIban(value) ? null : { iban: true };
};

/** Group validator on `company`: the VAT number must match the company's country. */
export const vatMatchesCountry: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const vatControl = group.get('vatNumber');
  const country = group.get('country')?.value as CountryCode | null;
  // A disabled control means "not VAT registered": nothing to check.
  if (!vatControl || vatControl.disabled || !country || vatControl.value === '') {
    return null;
  }
  const problem = checkVat(vatControl.value as string, country);
  return problem ? { vat: { problem, country } } : null;
};

/** For a FormRecord of checkboxes: at least `min` must be ticked. */
export function minSelected(min: number): ValidatorFn {
  return (group) => {
    const ticked = Object.values((group.value ?? {}) as Record<string, boolean>).filter(Boolean).length;
    return ticked >= min ? null : { minSelected: { min, actual: ticked } };
  };
}

/**
 * Async "store name taken" check. Call it in an injection context (a field initializer).
 * Angular unsubscribes from the previous run when the value changes, so the timer is
 * a debounce, and an in-flight request for an older value is cancelled, never applied.
 */
export function storeNameAvailable(debounceMs = 400): AsyncValidatorFn {
  const api = inject(SellerApi);
  return (control) => {
    const name = ((control.value as string | null) ?? '').trim();
    if (name.length < 3) {
      return of(null);
    }
    return timer(debounceMs).pipe(
      switchMap(() => api.checkStoreName(name)),
      map((result) => (result.available ? null : { storeNameTaken: { suggestion: result.suggestion ?? null } })),
      // Fail open: a flaky network must not block onboarding. The server re-checks on submit.
      catchError(() => of(null)),
    );
  };
}
```

**src/app/sellers/onboarding/seller-api.ts**

```ts
import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { NameAvailability, SellerOnboardingRequest } from './seller-onboarding.model';

@Injectable({ providedIn: 'root' })
export class SellerApi {
  private readonly http = inject(HttpClient);

  checkStoreName(name: string): Observable<NameAvailability> {
    return this.http.get<NameAvailability>('/api/sellers/name-availability', { params: { name } });
  }

  submitOnboarding(request: SellerOnboardingRequest): Promise<{ sellerId: string }> {
    return firstValueFrom(this.http.post<{ sellerId: string }>('/api/sellers/onboarding', request));
  }
}
```

### The typed form, and the payload mapping

**src/app/sellers/onboarding/seller-onboarding-form.ts**

```ts
import { AsyncValidatorFn, FormControl, FormRecord, NonNullableFormBuilder, Validators } from '@angular/forms';
import { BIC_PATTERN, normalizeIban, normalizeVat } from './eu-rules';
import { minSelected, ibanValidator, vatMatchesCountry } from './seller-validators';
import { Address, CountryCode, DynamicValue, SellerOnboardingRequest } from './seller-onboarding.model';

export function createAddressGroup(fb: NonNullableFormBuilder, country: CountryCode | null = null) {
  return fb.group({
    line1: ['', [Validators.required, Validators.maxLength(100)]],
    line2: ['', [Validators.maxLength(100)]],
    postalCode: ['', [Validators.required, Validators.pattern(/^[A-Z0-9 -]{3,10}$/i)]],
    city: ['', [Validators.required, Validators.maxLength(60)]],
    country: fb.control<CountryCode | null>(country, Validators.required),
  });
}

export type AddressGroup = ReturnType<typeof createAddressGroup>;

/** Builds the whole typed form. Types are inferred: no `any`, no hand-written interfaces to drift. */
export function createSellerOnboardingForm(fb: NonNullableFormBuilder, storeNameCheck: AsyncValidatorFn) {
  return fb.group({
    store: fb.group({
      name: fb.control('', {
        validators: [Validators.required, Validators.minLength(3), Validators.maxLength(60)],
        asyncValidators: [storeNameCheck],
      }),
      slug: fb.control('', {
        validators: [Validators.required, Validators.pattern(/^[a-z0-9-]{3,40}$/)],
        updateOn: 'blur',
      }),
      // Keys come from the catalogue API at runtime, so this is a FormRecord.
      categories: new FormRecord<FormControl<boolean>>({}, { validators: [minSelected(1)] }),
      description: ['', [Validators.required, Validators.maxLength(2000)]],
    }),
    company: fb.group(
      {
        legalName: ['', [Validators.required, Validators.maxLength(120)]],
        country: fb.control<CountryCode | null>(null, Validators.required),
        registrationNumber: ['', [Validators.required, Validators.maxLength(40)]],
        vatRegistered: [true],
        // Don't shout "invalid" after the second character: validate when the field is left.
        vatNumber: fb.control('', { validators: [Validators.required], updateOn: 'blur' }),
        // Country-specific fields, rendered from JSON (see DynamicFields).
        extra: new FormRecord<FormControl<DynamicValue>>({}),
      },
      { validators: [vatMatchesCountry] },
    ),
    registeredAddress: createAddressGroup(fb),
    shipsFromRegisteredAddress: [true],
    // Validators.maxLength works on arrays too: it checks .length.
    warehouses: fb.array<AddressGroup>([], { validators: [Validators.maxLength(5)] }),
    bank: fb.group({
      accountHolder: ['', [Validators.required, Validators.maxLength(120)]],
      iban: ['', [Validators.required, ibanValidator]],
      bic: ['', [Validators.required, Validators.pattern(BIC_PATTERN)]],
    }),
    firstProduct: fb.group({
      title: ['', [Validators.required, Validators.maxLength(120)]],
      // Integer cents. The max is a sanity check that catches decimal-separator accidents.
      priceMinor: fb.control<number | null>(null, [
        Validators.required,
        Validators.min(1),
        Validators.max(500_000_000), // 5,000,000.00
      ]),
      stock: [1, [Validators.required, Validators.min(0), Validators.max(100_000)]],
    }),
    policies: fb.group({
      // 14 days matches the EU's withdrawal period for online purchases.
      returnWindowDays: [30, [Validators.required, Validators.min(14), Validators.max(90)]],
      acceptedTerms: [false, [Validators.requiredTrue]],
    }),
  });
}

export type SellerOnboardingForm = ReturnType<typeof createSellerOnboardingForm>;

function present<T>(value: T | null, path: string): T {
  if (value === null) {
    throw new Error(`Form value ${path} is missing; submit only a valid form.`);
  }
  return value;
}

function toAddress(raw: ReturnType<AddressGroup['getRawValue']>, path: string): Address {
  return {
    line1: raw.line1.trim(),
    line2: raw.line2.trim(),
    postalCode: raw.postalCode.trim().toUpperCase(),
    city: raw.city.trim(),
    country: present(raw.country, `${path}.country`),
  };
}

/** The ONLY place form values become an API payload. Explicit, typed and testable. */
export function toOnboardingRequest(form: SellerOnboardingForm, currency: string): SellerOnboardingRequest {
  // getRawValue(), not value: value silently drops disabled controls
  // (the launch-day "112 payouts without a country" bug).
  const v = form.getRawValue();
  return {
    store: {
      name: v.store.name.trim(),
      slug: v.store.slug,
      categories: Object.entries(v.store.categories)
        .filter(([, ticked]) => ticked)
        .map(([key]) => key),
      description: v.store.description.trim(),
    },
    company: {
      legalName: v.company.legalName.trim(),
      country: present(v.company.country, 'company.country'),
      registrationNumber: v.company.registrationNumber.trim(),
      vatNumber: v.company.vatRegistered ? normalizeVat(v.company.vatNumber) : null,
      extra: v.company.extra,
    },
    registeredAddress: toAddress(v.registeredAddress, 'registeredAddress'),
    warehouses: v.shipsFromRegisteredAddress
      ? []
      : v.warehouses.map((w, i) => toAddress(w, `warehouses.${i}`)),
    bank: {
      accountHolder: v.bank.accountHolder.trim(),
      iban: normalizeIban(v.bank.iban),
      bic: v.bank.bic.toUpperCase(),
    },
    firstProduct: {
      title: v.firstProduct.title.trim(),
      price: { amountMinor: present(v.firstProduct.priceMinor, 'firstProduct.priceMinor'), currency },
      stock: v.firstProduct.stock,
    },
    policies: { ...v.policies },
  };
}
```

### Error messages that work zoneless

**src/app/shared/forms/error-messages.ts**

```ts
import { ValidationErrors } from '@angular/forms';

/** One plain-language message per field: the first error wins. */
export function describeErrors(errors: ValidationErrors): string {
  // Validators.requiredTrue also reports its error under the 'required' key.
  if (errors['required']) return 'This field is required.';
  if (errors['minlength']) return `Use at least ${errors['minlength'].requiredLength} characters.`;
  if (errors['maxlength']) return `Use at most ${errors['maxlength'].requiredLength} characters.`;
  if (errors['min']) return `The minimum is ${errors['min'].min}.`;
  if (errors['max']) return `That's higher than we allow. Check the decimal separator.`;
  if (errors['pattern']) return 'Check the format of this field.';
  if (errors['iban']) return 'This IBAN fails its checksum. Check for a typo.';
  if (errors['moneyFormat']) return "We couldn't read that amount. Try 1299,00 or 1299.00.";
  if (errors['storeNameTaken']) {
    const suggestion = errors['storeNameTaken'].suggestion as string | null;
    return suggestion ? `That name is taken. How about "${suggestion}"?` : 'That name is taken.';
  }
  if (errors['minSelected']) return 'Choose at least one category.';
  if (errors['server']) return String(errors['server']);
  return 'Check this field.';
}
```

**src/app/shared/forms/field-errors.ts**

```ts
import { Component, computed, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { startWith, switchMap } from 'rxjs';
import { describeErrors } from './error-messages';

/**
 * Shows a control's first error after it's touched. Driven by control.events, so it
 * refreshes when an async validator answers, even in a zoneless app with no template event.
 */
@Component({
  selector: 'qc-field-errors',
  template: `
    @if (pending()) {
      <p class="field-hint" role="status">Checking…</p>
    } @else if (message(); as text) {
      <p class="field-error" [id]="fieldId() + '-error'">{{ text }}</p>
    }
  `,
})
export class FieldErrors {
  readonly control = input.required<AbstractControl>();
  readonly fieldId = input.required<string>();

  /** Ticks on every value, status, touched, pristine, reset or submit event. */
  private readonly tick = toSignal(
    toObservable(this.control).pipe(switchMap((control) => control.events.pipe(startWith(null)))),
  );

  protected readonly pending = computed(() => {
    this.tick();
    return this.control().pending;
  });

  protected readonly message = computed(() => {
    this.tick();
    const control = this.control();
    return control.touched && control.errors ? describeErrors(control.errors) : null;
  });
}
```

### The `ControlValueAccessor` money input

**src/app/shared/forms/money.ts**

```ts
export interface MoneyFormat {
  readonly group: string;
  readonly decimal: string;
  readonly fractionDigits: number;
}

const cache = new Map<string, MoneyFormat>();

/** Learn a locale's separators by formatting a known number and reading the parts. */
export function moneyFormat(locale: string, currency: string): MoneyFormat {
  const key = `${locale}|${currency}`;
  const cached = cache.get(key);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const parts = formatter.formatToParts(1234567.89);
  const format: MoneyFormat = {
    group: parts.find((p) => p.type === 'group')?.value ?? ',',
    decimal: parts.find((p) => p.type === 'decimal')?.value ?? '.',
    fractionDigits: formatter.resolvedOptions().maximumFractionDigits ?? 2,
  };
  cache.set(key, format);
  return format;
}

const SEPARATORS = /[.,'’]/g;

/**
 * Parses what a human typed into integer minor units.
 * Returns null for empty input and NaN for input we can't read.
 *   de-DE "1.299,00" -> 129900    fr-FR "1 299,00" -> 129900    en-IE "1,299.00" -> 129900
 *   de-DE "1299.00"  -> 129900    (a lone foreign separator with 1-2 digits after it is a decimal point)
 */
export function parseMoneyOrNull(text: string, locale: string, currency: string): number | null {
  // \s also matches no-break and narrow no-break spaces, the French group separators.
  const compact = text.replace(/\s/g, '');
  return compact === '' ? null : parseCompact(compact, locale, currency);
}

function parseCompact(compact: string, locale: string, currency: string): number {
  const { decimal, fractionDigits } = moneyFormat(locale, currency);
  let s = compact;
  const negative = s.startsWith('-');
  s = s.replace(/[^\d.,'’]/g, ''); // drop currency symbols, letters and signs
  if (!/\d/.test(s)) {
    return Number.NaN; // only letters or symbols: unreadable, not zero
  }

  let integerPart = s;
  let fractionPart = '';
  const decimalAt = fractionDigits > 0 ? s.lastIndexOf(decimal) : -1;
  if (decimalAt >= 0) {
    integerPart = s.slice(0, decimalAt);
    fractionPart = s.slice(decimalAt + 1);
  } else if (fractionDigits > 0) {
    const lastSeparator = Math.max(...[...s.matchAll(SEPARATORS)].map((m) => m.index ?? -1), -1);
    const after = lastSeparator >= 0 ? s.slice(lastSeparator + 1) : '';
    if (lastSeparator >= 0 && /^\d+$/.test(after) && after.length <= fractionDigits) {
      integerPart = s.slice(0, lastSeparator);
      fractionPart = after;
    }
  }

  const integerDigits = integerPart.replace(SEPARATORS, '') || '0';
  if (!/^\d+$/.test(integerDigits) || !/^\d*$/.test(fractionPart) || fractionPart.length > fractionDigits) {
    return Number.NaN;
  }
  const minor =
    Number(integerDigits) * 10 ** fractionDigits + Number(fractionPart.padEnd(fractionDigits, '0') || '0');
  if (!Number.isSafeInteger(minor)) {
    return Number.NaN;
  }
  return negative ? -minor : minor;
}

/** Minor units to an editable string with grouping and decimals, but no currency symbol. */
export function formatMoneyPlain(minor: number, locale: string, currency: string): string {
  const { fractionDigits } = moneyFormat(locale, currency);
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(minor / 10 ** fractionDigits);
}

export function currencySymbol(locale: string, currency: string): string {
  const parts = new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0);
  return parts.find((p) => p.type === 'currency')?.value ?? currency;
}
```

This is the path that a typed amount takes through `parseMoneyOrNull`:

```mermaid
flowchart TB
  raw["What the seller typed"] --> sp["Remove every space,<br/>including no-break spaces"]
  sp --> empty{"Anything left?"}
  empty -->|"no"| nul["null<br/>an empty field"]
  empty -->|"yes"| sym["Drop currency symbols,<br/>letters and signs.<br/>No digits left gives NaN"]
  sym --> dec{"Contains the locale's<br/>decimal separator?"}
  dec -->|"yes"| split["Split there into<br/>whole part and fraction"]
  dec -->|"no"| lone{"Is the last separator followed by<br/>no more digits than the currency allows?"}
  lone -->|"yes, so it is a decimal point"| split
  lone -->|"no"| whole["A whole amount,<br/>no fraction"]
  split --> check{"Only digits once group separators go,<br/>and a short enough fraction?"}
  whole --> check
  check -->|"yes"| minor["Integer minor units<br/>de-DE 1.299,00 and 1299.00 both give 129900"]
  check -->|"no"| nan["NaN<br/>MoneyInput reports moneyFormat"]
```

**src/app/shared/forms/money-input.ts**

```ts
import { Component, computed, effect, forwardRef, inject, input, LOCALE_ID, signal, untracked } from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import { currencySymbol, formatMoneyPlain, parseMoneyOrNull } from './money';

/**
 * A locale-aware money box for reactive and template-driven forms.
 * The form control holds integer minor units (number | null); the human sees "1.299,00".
 */
@Component({
  selector: 'qc-money-input',
  providers: [
    // forwardRef: the class is referenced inside its own decorator, before it's fully defined.
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MoneyInput), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => MoneyInput), multi: true },
  ],
  host: { class: 'money-input' },
  template: `
    <span class="money-input__symbol" aria-hidden="true">{{ symbol() }}</span>
    <input
      #box
      type="text"
      inputmode="decimal"
      autocomplete="off"
      [id]="inputId()"
      [value]="text()"
      [disabled]="disabled()"
      [attr.aria-describedby]="describedBy()"
      [attr.aria-label]="ariaLabel()"
      (input)="onInput(box.value)"
      (blur)="onBlur()"
    />
    <span class="money-input__code">{{ currency() }}</span>
  `,
})
export class MoneyInput implements ControlValueAccessor, Validator {
  readonly currency = input.required<string>();
  readonly locale = input<string>(inject(LOCALE_ID));
  readonly inputId = input<string>();
  readonly describedBy = input<string>();
  readonly ariaLabel = input<string>();

  protected readonly text = signal('');
  protected readonly disabled = signal(false);
  protected readonly symbol = computed(() => currencySymbol(this.locale(), this.currency()));

  private minor: number | null = null;
  private unreadable = false;
  private onChange: (value: number | null) => void = () => {};
  private onTouched: () => void = () => {};
  private onValidatorChange: () => void = () => {};

  constructor() {
    // If the currency or locale changes, reformat and ask the form to re-validate.
    effect(() => {
      const locale = this.locale();
      const currency = this.currency();
      untracked(() => {
        if (this.minor !== null) {
          this.text.set(formatMoneyPlain(this.minor, locale, currency));
        }
        this.onValidatorChange();
      });
    });
  }

  // ---- ControlValueAccessor: form -> view ----
  writeValue(value: number | null): void {
    this.minor = value;
    this.unreadable = false;
    // A signal, so the view updates even though no template event fired (zoneless-safe).
    this.text.set(value === null ? '' : formatMoneyPlain(value, this.locale(), this.currency()));
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  // ---- Validator: errors only this component can see ----
  validate(_control: AbstractControl): ValidationErrors | null {
    return this.unreadable ? { moneyFormat: true } : null;
  }

  registerOnValidatorChange(fn: () => void): void {
    this.onValidatorChange = fn;
  }

  // ---- view -> form ----
  protected onInput(raw: string): void {
    this.text.set(raw); // never reformat while the user is typing
    const parsed = parseMoneyOrNull(raw, this.locale(), this.currency());
    this.unreadable = parsed !== null && Number.isNaN(parsed);
    this.minor = this.unreadable ? null : parsed;
    this.onChange(this.minor); // the model only ever sees a number or null, never garbage
  }

  protected onBlur(): void {
    if (this.minor !== null) {
      this.text.set(formatMoneyPlain(this.minor, this.locale(), this.currency()));
    }
    this.onTouched();
  }
}
```

### The onboarding component

**src/app/sellers/onboarding/seller-onboarding.ts**

```ts
import { afterNextRender, Component, computed, effect, inject, Injector, input, signal, untracked } from '@angular/core';
import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  PristineChangeEvent,
  ReactiveFormsModule,
} from '@angular/forms';
import { Router } from '@angular/router';
import { filter, firstValueFrom, map, startWith } from 'rxjs';
import { HasUnsavedChanges } from '../../core/navigation/unsaved-changes-guard';
import { FieldErrors } from '../../shared/forms/field-errors';
import { describeErrors } from '../../shared/forms/error-messages';
import { MoneyInput } from '../../shared/forms/money-input';
import { DynamicFields } from './dynamic-fields';
import { FieldConfig } from './field-config';
import { createAddressGroup, createSellerOnboardingForm, toOnboardingRequest } from './seller-onboarding-form';
import { EU_COUNTRIES } from './seller-onboarding.model';
import { SellerApi } from './seller-api';
import { storeNameAvailable } from './seller-validators';

export interface CategoryOption {
  readonly key: string;
  readonly label: string;
}

interface SummaryItem {
  readonly fieldId: string;
  readonly message: string;
}

const LOCALES: Record<string, string> = { DE: 'de-DE', FR: 'fr-FR', NL: 'nl-NL', IT: 'it-IT', ES: 'es-ES' };

@Component({
  selector: 'qc-seller-onboarding',
  imports: [ReactiveFormsModule, FieldErrors, MoneyInput, DynamicFields],
  templateUrl: './seller-onboarding.html',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class SellerOnboarding implements HasUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SellerApi);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  /** Resolved by the route (Chapter 7) and bound by withComponentInputBinding. */
  readonly categories = input.required<readonly CategoryOption[]>();

  protected readonly countries = EU_COUNTRIES;
  protected readonly form = createSellerOnboardingForm(this.fb, storeNameAvailable());
  private readonly company = this.form.controls.company.controls;

  // ---- Signals derived from the form, so the template stays correct without Zone.js ----
  protected readonly country = toSignal(this.company.country.valueChanges, { initialValue: null });
  protected readonly vatRegistered = toSignal(this.company.vatRegistered.valueChanges, { initialValue: true });
  protected readonly shipsFromHq = toSignal(this.form.controls.shipsFromRegisteredAddress.valueChanges, {
    initialValue: true,
  });
  protected readonly dirty = toSignal(
    this.form.events.pipe(
      filter((e): e is PristineChangeEvent => e instanceof PristineChangeEvent),
      map((e) => !e.pristine),
    ),
    { initialValue: false },
  );
  protected readonly locale = computed(() => LOCALES[this.country() ?? ''] ?? 'en-IE');

  /** Country-specific fields from JSON. An undefined URL keeps the resource idle. */
  protected readonly countryFields = httpResource<FieldConfig[]>(() => {
    const country = this.country();
    return country ? `/api/sellers/onboarding-fields/${country}` : undefined;
  });

  protected readonly submitting = signal(false);
  protected readonly summary = signal<readonly SummaryItem[]>([]);
  protected readonly formError = signal<string | null>(null);

  constructor() {
    // Conditional validation in reactive forms = enable/disable. Disabled controls skip validators.
    this.company.vatRegistered.valueChanges
      .pipe(startWith(this.company.vatRegistered.value), takeUntilDestroyed())
      .subscribe((registered) => (registered ? this.company.vatNumber.enable() : this.company.vatNumber.disable()));

    this.form.controls.shipsFromRegisteredAddress.valueChanges
      .pipe(startWith(this.form.controls.shipsFromRegisteredAddress.value), takeUntilDestroyed())
      .subscribe((fromHq) => (fromHq ? this.warehouses.disable() : this.warehouses.enable()));

    // Category keys arrive at runtime: exactly what FormRecord is for.
    effect(() => {
      const options = this.categories();
      untracked(() => {
        const record = this.form.controls.store.controls.categories;
        for (const option of options) {
          // contains() ignores disabled controls; check the controls map instead.
          if (!record.controls[option.key]) {
            record.addControl(option.key, new FormControl(false, { nonNullable: true }));
          }
        }
      });
    });
  }

  protected get warehouses() {
    return this.form.controls.warehouses;
  }

  protected addWarehouse(): void {
    if (this.warehouses.length < 5) {
      this.warehouses.push(createAddressGroup(this.fb, this.country()));
    }
  }

  protected removeWarehouse(index: number): void {
    this.warehouses.removeAt(index);
  }

  hasUnsavedChanges(): boolean {
    return this.dirty() && !this.submitting();
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
    }
  }

  protected async submit(): Promise<void> {
    this.formError.set(null);
    this.form.markAllAsTouched();

    // Wait for any running async check (the store name) to settle before deciding.
    if (this.form.pending) {
      await firstValueFrom(this.form.statusChanges.pipe(filter((status) => status !== 'PENDING')));
    }
    if (this.form.invalid) {
      this.summary.set(collectErrors(this.form));
      // Focus the summary once it has rendered, so screen readers announce it.
      afterNextRender(() => document.getElementById('error-summary')?.focus(), { injector: this.injector });
      return;
    }

    this.summary.set([]);
    this.submitting.set(true);
    try {
      const { sellerId } = await this.api.submitOnboarding(toOnboardingRequest(this.form, 'EUR'));
      this.form.markAsPristine(); // lets the unsaved-changes guard wave us through
      await this.router.navigate(['/sellers', sellerId, 'welcome']);
    } catch (error) {
      if (!applyServerErrors(this.form, error)) {
        this.formError.set('Something went wrong on our side. Your answers are safe; please try again.');
      } else {
        this.summary.set(collectErrors(this.form));
      }
    } finally {
      this.submitting.set(false);
    }
  }

  protected focusField(fieldId: string): void {
    document.getElementById(fieldId)?.focus();
  }
}

function childrenOf(control: AbstractControl): [string, AbstractControl][] {
  if (control instanceof FormGroup) {
    return Object.entries(control.controls); // FormRecord extends FormGroup
  }
  if (control instanceof FormArray) {
    return control.controls.map((child, index): [string, AbstractControl] => [String(index), child]);
  }
  return [];
}

/** Walks the tree and lists every invalid control as "field id -> message". */
function collectErrors(control: AbstractControl, path = ''): SummaryItem[] {
  if (control.disabled) {
    return [];
  }
  const own: SummaryItem[] =
    control.errors && path ? [{ fieldId: path.replace(/\./g, '-'), message: describeErrors(control.errors) }] : [];
  return [
    ...own,
    ...childrenOf(control).flatMap(([key, child]) => collectErrors(child, path ? `${path}.${key}` : key)),
  ];
}

/**
 * Maps an ASP.NET Core ValidationProblemDetails ({ errors: { "company.vatNumber": ["..."] } })
 * onto controls. Vivek's API returns camelCase dotted paths; agree this format with your API team.
 */
function applyServerErrors(form: FormGroup, error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400 || !error.error?.errors) {
    return false;
  }
  const problems = error.error.errors as Record<string, string[]>;
  let applied = false;
  for (const [rawPath, messages] of Object.entries(problems)) {
    const path = rawPath.replace(/\[(\d+)\]/g, '.$1'); // warehouses[1].city -> warehouses.1.city
    const control = form.get(path);
    if (control) {
      control.setErrors({ ...control.errors, server: messages[0] ?? 'Check this field.' });
      control.markAsTouched();
      applied = true;
    }
  }
  return applied;
}
```

These are the states that the form goes through when `submit()` runs:

```mermaid
stateDiagram-v2
  state "Editing" as Editing
  state "Checking validity" as Checking
  state "Waiting for the async check" as Waiting
  state "Error summary shown and focused" as Summary
  state "Submitting, button disabled" as Submitting
  state "Field errors from the server" as ServerErrors
  state "Form-level error, answers kept" as FormError
  [*] --> Editing
  Editing --> Checking: Submit marks every field touched
  Checking --> Waiting: a control is still pending
  Waiting --> Checking: the status settles
  Checking --> Summary: the form is invalid
  Summary --> Editing: the seller fixes fields
  Checking --> Submitting: the form is valid
  Submitting --> ServerErrors: 400 with field paths
  Submitting --> FormError: any other failure
  ServerErrors --> Editing: errors shown on their fields
  FormError --> Editing: try again
  Submitting --> [*]: marked pristine, navigate to welcome
```

**src/app/sellers/onboarding/seller-onboarding.html** (abridged to the interesting sections; the remaining fields follow the same pattern)

```html
<form [formGroup]="form" (ngSubmit)="submit()" novalidate class="onboarding">
  @if (summary().length > 0) {
    <section id="error-summary" class="error-summary" tabindex="-1" role="alert" aria-labelledby="summary-title">
      <h2 id="summary-title">Please fix {{ summary().length }} {{ summary().length === 1 ? 'problem' : 'problems' }}</h2>
      <ul>
        @for (item of summary(); track item.fieldId) {
          <li><button type="button" class="link-button" (click)="focusField(item.fieldId)">{{ item.message }}</button></li>
        }
      </ul>
    </section>
  }

  <fieldset formGroupName="store">
    <legend>Your store</legend>

    <label for="store-name">Store name</label>
    <input id="store-name" formControlName="name" autocomplete="organization" aria-describedby="store-name-error" />
    <qc-field-errors [control]="form.controls.store.controls.name" fieldId="store-name" />

    <fieldset formGroupName="categories" class="checkbox-grid">
      <legend>What will you sell?</legend>
      @for (option of categories(); track option.key) {
        <label><input type="checkbox" [formControlName]="option.key" /> {{ option.label }}</label>
      }
    </fieldset>
    <qc-field-errors [control]="form.controls.store.controls.categories" fieldId="store-categories" />
  </fieldset>

  <fieldset formGroupName="company">
    <legend>Your company</legend>

    <label for="company-country">Country of registration</label>
    <select id="company-country" formControlName="country">
      <option [ngValue]="null" disabled>Choose a country</option>
      @for (code of countries; track code) {
        <option [ngValue]="code">{{ code }}</option>
      }
    </select>
    <qc-field-errors [control]="form.controls.company.controls.country" fieldId="company-country" />

    <label><input type="checkbox" formControlName="vatRegistered" /> We are VAT registered</label>
    @if (vatRegistered()) {
      <label for="company-vatNumber">VAT number</label>
      <input id="company-vatNumber" formControlName="vatNumber" aria-describedby="company-vatNumber-error" />
      <qc-field-errors [control]="form.controls.company.controls.vatNumber" fieldId="company-vatNumber" />
      @if (form.controls.company.errors?.['vat']; as vat) {
        <p class="field-error">
          {{ vat.problem === 'countryMismatch' ? 'A ' + vat.country + ' company needs a VAT number starting with ' + vat.country + '.' : 'This does not look like a ' + vat.country + ' VAT number.' }}
        </p>
      }
    }

    @if (countryFields.hasValue()) {
      <qc-dynamic-fields [config]="countryFields.value()" [group]="form.controls.company.controls.extra" idPrefix="company-extra" />
    } @else if (countryFields.isLoading()) {
      <p role="status">Loading the fields for your country…</p>
    } @else if (countryFields.error()) {
      <p role="alert">
        We couldn't load the extra fields for your country.
        <button type="button" (click)="countryFields.reload()">Try again</button>
      </p>
    }
  </fieldset>

  <fieldset>
    <legend>Where do you ship from?</legend>
    <label><input type="checkbox" formControlName="shipsFromRegisteredAddress" /> We ship from our registered address</label>

    @if (!shipsFromHq()) {
      <div formArrayName="warehouses">
        @for (warehouse of warehouses.controls; track warehouse; let i = $index) {
          <fieldset [formGroupName]="i" class="warehouse">
            <legend>Warehouse {{ i + 1 }}</legend>
            <label [for]="'warehouses-' + i + '-line1'">Street and number</label>
            <input [id]="'warehouses-' + i + '-line1'" formControlName="line1" />
            <qc-field-errors [control]="warehouse.controls.line1" [fieldId]="'warehouses-' + i + '-line1'" />
            <label [for]="'warehouses-' + i + '-postalCode'">Postal code</label>
            <input [id]="'warehouses-' + i + '-postalCode'" formControlName="postalCode" />
            <qc-field-errors [control]="warehouse.controls.postalCode" [fieldId]="'warehouses-' + i + '-postalCode'" />
            <label [for]="'warehouses-' + i + '-city'">City</label>
            <input [id]="'warehouses-' + i + '-city'" formControlName="city" />
            <qc-field-errors [control]="warehouse.controls.city" [fieldId]="'warehouses-' + i + '-city'" />
            <button type="button" (click)="removeWarehouse(i)">Remove warehouse {{ i + 1 }}</button>
          </fieldset>
        }
      </div>
      <button type="button" (click)="addWarehouse()" [disabled]="warehouses.length >= 5">Add a warehouse</button>
    }
  </fieldset>

  <fieldset formGroupName="bank">
    <legend>Payouts</legend>
    <label for="bank-iban">IBAN</label>
    <input id="bank-iban" formControlName="iban" autocomplete="off" aria-describedby="bank-iban-error" />
    <qc-field-errors [control]="form.controls.bank.controls.iban" fieldId="bank-iban" />
  </fieldset>

  <fieldset formGroupName="firstProduct">
    <legend>Your first product</legend>
    <label for="firstProduct-priceMinor">Price</label>
    <qc-money-input
      formControlName="priceMinor"
      currency="EUR"
      [locale]="locale()"
      inputId="firstProduct-priceMinor"
      describedBy="firstProduct-priceMinor-error"
    />
    <qc-field-errors [control]="form.controls.firstProduct.controls.priceMinor" fieldId="firstProduct-priceMinor" />
  </fieldset>

  <fieldset formGroupName="policies">
    <legend>Policies</legend>
    <label><input id="policies-acceptedTerms" type="checkbox" formControlName="acceptedTerms" /> I accept the seller terms</label>
    <qc-field-errors [control]="form.controls.policies.controls.acceptedTerms" fieldId="policies-acceptedTerms" />
  </fieldset>

  @if (formError(); as message) {
    <p role="alert" class="form-error">{{ message }}</p>
  }

  <button type="submit" [disabled]="submitting()">{{ submitting() ? 'Submitting…' : 'Submit application' }}</button>
  @if (dirty()) {
    <span class="hint">Unsaved changes</span>
  }
</form>
```

> **Small test:** In the template above, the buttons in the error list move the cursor to fields by `id`. The `id` is built from the control's dotted path (`company.vatNumber` becomes `company-vatNumber`). The cross-field VAT error is on the `company` group, not on `vatNumber`. What will `collectErrors` produce for it? How would you make that list item move to the VAT box?

<details><summary>Answer</summary>

`collectErrors` visits the `company` group with the path `company`, sees `errors = { vat: ... }`, and produces an item with `fieldId: 'company'` and the general "Check this field." message, because `describeErrors` does not know the `vat` key.

Clicking it moves nowhere, because no element has `id="company"`. There are two small fixes. Teach `describeErrors` the `vat` key.

Add a map from group error keys to the field they are about (`{ vat: 'company-vatNumber' }`), which `collectErrors` checks before it uses the group's own path. (Signal Forms avoid this problem: `validateTree` can put a cross-field error directly on the child field.)

</details>

### Dynamic country fields from JSON

**src/app/sellers/onboarding/field-config.ts**

```ts
/** A closed vocabulary: the renderer understands these types and validators, and nothing else. */
export interface FieldConfig {
  readonly key: string;
  readonly type: 'text' | 'number' | 'select' | 'checkbox';
  readonly label: string;
  readonly hint?: string;
  readonly required?: boolean;
  /** A regex source string from our own API; never from user input. */
  readonly pattern?: string;
  readonly maxLength?: number;
  readonly min?: number;
  readonly max?: number;
  readonly options?: readonly { readonly value: string; readonly label: string }[];
}
```

This is what the API sends for a German seller of electronics (illustrative):

```json
[
  {
    "key": "commercialRegisterNumber",
    "type": "text",
    "label": "Commercial register number (Handelsregisternummer)",
    "hint": "For example HRB 123456",
    "required": true,
    "pattern": "^HR[AB] ?\\d{1,6}$",
    "maxLength": 20
  },
  { "key": "registerCourt", "type": "text", "label": "Register court", "required": true, "maxLength": 80 },
  {
    "key": "weeeNumber",
    "type": "text",
    "label": "WEEE registration number for electrical goods",
    "required": true,
    "pattern": "^DE ?\\d{8}$"
  }
]
```

And for a French seller: `[{ "key": "siret", "type": "text", "label": "SIRET number", "required": true, "pattern": "^\\d{14}$" }]`.

**src/app/sellers/onboarding/dynamic-fields.ts**

```ts
import { Component, computed, effect, input, untracked } from '@angular/core';
import { FormControl, FormRecord, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { FieldErrors } from '../../shared/forms/field-errors';
import { FieldConfig } from './field-config';
import { DynamicValue } from './seller-onboarding.model';

function validatorsFor(field: FieldConfig): ValidatorFn[] {
  const validators: ValidatorFn[] = [];
  if (field.required) validators.push(field.type === 'checkbox' ? Validators.requiredTrue : Validators.required);
  if (field.pattern) validators.push(Validators.pattern(field.pattern));
  if (field.maxLength !== undefined) validators.push(Validators.maxLength(field.maxLength));
  if (field.min !== undefined) validators.push(Validators.min(field.min));
  if (field.max !== undefined) validators.push(Validators.max(field.max));
  return validators;
}

function initialValue(field: FieldConfig): DynamicValue {
  if (field.type === 'checkbox') return false;
  if (field.type === 'text') return '';
  return null;
}

/** Renders a FieldConfig[] into controls inside a FormRecord owned by the parent form. */
@Component({
  selector: 'qc-dynamic-fields',
  imports: [ReactiveFormsModule, FieldErrors],
  templateUrl: './dynamic-fields.html',
})
export class DynamicFields {
  readonly config = input.required<readonly FieldConfig[]>();
  readonly group = input.required<FormRecord<FormControl<DynamicValue>>>();
  readonly idPrefix = input('extra');

  /** Pure: new controls for a new config. The template renders from this, so it's always consistent. */
  protected readonly fields = computed(() =>
    this.config().map((field) => ({
      field,
      id: `${this.idPrefix()}-${field.key}`,
      control: new FormControl<DynamicValue>(initialValue(field), { validators: validatorsFor(field) }),
    })),
  );

  constructor() {
    // Attach the controls to the parent's FormRecord: syncing into a non-signal API.
    effect(() => {
      const fields = this.fields();
      const group = this.group();
      untracked(() => {
        for (const key of Object.keys(group.controls)) {
          group.removeControl(key, { emitEvent: false });
        }
        for (const { field, control } of fields) {
          group.addControl(field.key, control, { emitEvent: false });
        }
        group.updateValueAndValidity();
      });
    });
  }
}
```

**src/app/sellers/onboarding/dynamic-fields.html**

```html
@for (item of fields(); track item.field.key) {
  <div class="field">
    @switch (item.field.type) {
      @case ('checkbox') {
        <label><input type="checkbox" [id]="item.id" [formControl]="item.control" /> {{ item.field.label }}</label>
      }
      @case ('select') {
        <label [for]="item.id">{{ item.field.label }}</label>
        <select [id]="item.id" [formControl]="item.control">
          <option [ngValue]="null" disabled>Choose…</option>
          @for (option of item.field.options ?? []; track option.value) {
            <option [ngValue]="option.value">{{ option.label }}</option>
          }
        </select>
      }
      @case ('number') {
        <label [for]="item.id">{{ item.field.label }}</label>
        <input type="number" [id]="item.id" [formControl]="item.control" [attr.min]="item.field.min" [attr.max]="item.field.max" />
      }
      @default {
        <label [for]="item.id">{{ item.field.label }}</label>
        <input type="text" [id]="item.id" [formControl]="item.control" [attr.maxlength]="item.field.maxLength" />
      }
    }
    @if (item.field.hint) {
      <p class="field-hint">{{ item.field.hint }}</p>
    }
    <qc-field-errors [control]="item.control" [fieldId]="item.id" />
  </div>
}
```

### The same core form in Signal Forms

Six weeks after launch, QuickCart builds every *new* form with Signal Forms and moves the sign-up form over section by section. This is the core of the sign-up form, with the model first.

> **Watch out!** The Signal Forms code below is **shape only — check the Signal Forms guide for your exact version**. The ideas are stable in v22. Small details (option names, the exact shape of server errors) are things to check in the guide for the version you run.

**src/app/sellers/onboarding-signals/seller-onboarding-model.ts**

```ts
import { CountryCode } from '../onboarding/seller-onboarding.model';

export interface AddressModel {
  line1: string;
  line2: string;
  postalCode: string;
  city: string;
  country: CountryCode | '';
}

/** The form's model IS the source of truth. Text fields use '' rather than null. */
export interface SellerOnboardingModel {
  store: { name: string; slug: string; description: string };
  company: { legalName: string; country: CountryCode | ''; vatRegistered: boolean; vatNumber: string };
  registeredAddress: AddressModel;
  shipsFromRegisteredAddress: boolean;
  warehouses: AddressModel[];
  bank: { accountHolder: string; iban: string; bic: string };
  firstProduct: { title: string; priceMinor: number | null; stock: number };
  policies: { returnWindowDays: number; acceptedTerms: boolean };
}

export function emptyAddress(country: CountryCode | '' = ''): AddressModel {
  return { line1: '', line2: '', postalCode: '', city: '', country };
}

export function emptyOnboarding(): SellerOnboardingModel {
  return {
    store: { name: '', slug: '', description: '' },
    company: { legalName: '', country: '', vatRegistered: true, vatNumber: '' },
    registeredAddress: emptyAddress(),
    shipsFromRegisteredAddress: true,
    warehouses: [],
    bank: { accountHolder: '', iban: '', bic: '' },
    firstProduct: { title: '', priceMinor: null, stock: 1 },
    policies: { returnWindowDays: 30, acceptedTerms: false },
  };
}
```

**src/app/sellers/onboarding-signals/seller-onboarding-schema.ts**

```ts
// Shape only — check the Signal Forms guide for your exact version.
import {
  applyEach,
  hidden,
  max,
  maxLength,
  min,
  minLength,
  pattern,
  required,
  schema,
  validate,
  validateHttp,
} from '@angular/forms/signals';
import { BIC_PATTERN, checkVat, isValidIban } from '../onboarding/eu-rules';
import { NameAvailability } from '../onboarding/seller-onboarding.model';
import { AddressModel, SellerOnboardingModel } from './seller-onboarding-model';

/** Reusable: applied to the registered address and to every warehouse. */
export const addressSchema = schema<AddressModel>((a) => {
  required(a.line1, { message: 'Enter the street and number.' });
  maxLength(a.line1, 100, { message: 'Use at most 100 characters.' });
  required(a.postalCode, { message: 'Enter a postal code.' });
  pattern(a.postalCode, /^[A-Z0-9 -]{3,10}$/i, { message: 'Check the postal code.' });
  required(a.city, { message: 'Enter a city.' });
  required(a.country, { message: 'Choose a country.' });
});

export const sellerOnboardingSchema = schema<SellerOnboardingModel>((s) => {
  // ---- Store, including the async availability check ----
  required(s.store.name, { message: 'Choose a store name.' });
  minLength(s.store.name, 3, { message: 'Use at least 3 characters.' });
  maxLength(s.store.name, 60, { message: 'Use at most 60 characters.' });
  validateHttp(s.store.name, {
    // Return undefined to skip the request (too short to bother the server).
    request: ({ value }) => {
      const name = value().trim();
      return name.length >= 3 ? `/api/sellers/name-availability?name=${encodeURIComponent(name)}` : undefined;
    },
    onSuccess: (result: NameAvailability) =>
      result.available
        ? null
        : {
            kind: 'storeNameTaken',
            message: result.suggestion ? `That name is taken. How about "${result.suggestion}"?` : 'That name is taken.',
          },
    // Fail open: the server checks again on submit.
    onError: () => null,
    debounce: 400,
  });

  // ---- Company: conditional and cross-field rules are ordinary rules ----
  required(s.company.legalName, { message: 'Enter the legal company name.' });
  required(s.company.country, { message: 'Choose the country of registration.' });
  required(s.company.vatNumber, {
    message: 'Enter your VAT number.',
    when: ({ valueOf }) => valueOf(s.company.vatRegistered),
  });
  validate(s.company.vatNumber, ({ value, valueOf }) => {
    const country = valueOf(s.company.country);
    if (!valueOf(s.company.vatRegistered) || country === '' || value() === '') {
      return null;
    }
    const problem = checkVat(value(), country);
    if (problem === 'countryMismatch') {
      return { kind: 'vatCountry', message: `A ${country} company needs a VAT number starting with ${country}.` };
    }
    return problem ? { kind: 'vatFormat', message: `This doesn't look like a ${country} VAT number.` } : null;
  });

  // ---- Addresses: one schema, applied to one object and to every array item ----
  applyEach(s.warehouses, addressSchema);
  // Hidden fields skip validation, and their values stay in the model.
  hidden(s.warehouses, { when: ({ valueOf }) => valueOf(s.shipsFromRegisteredAddress) });
  validate(s.warehouses, ({ value }) =>
    value().length > 5 ? { kind: 'tooManyWarehouses', message: 'Add at most five warehouses.' } : null,
  );

  // ---- Bank ----
  required(s.bank.accountHolder, { message: 'Enter the account holder.' });
  required(s.bank.iban, { message: 'Enter an IBAN.' });
  validate(s.bank.iban, ({ value }) =>
    value() === '' || isValidIban(value())
      ? null
      : { kind: 'iban', message: 'This IBAN fails its checksum. Check for a typo.' },
  );
  pattern(s.bank.bic, BIC_PATTERN, { message: 'Enter an 8- or 11-character BIC.' });

  // ---- First product: integer cents with a sanity ceiling ----
  required(s.firstProduct.title, { message: 'Enter a product title.' });
  required(s.firstProduct.priceMinor, { message: 'Enter a price.' });
  min(s.firstProduct.priceMinor, 1, { message: 'The price must be above zero.' });
  max(s.firstProduct.priceMinor, 500_000_000, { message: "That's higher than we allow. Check the decimal separator." });

  // ---- Policies ----
  min(s.policies.returnWindowDays, 14, { message: 'Offer at least 14 days.' });
  max(s.policies.returnWindowDays, 90, { message: 'Offer at most 90 days.' });
  validate(s.policies.acceptedTerms, ({ value }) =>
    value() ? null : { kind: 'terms', message: 'Accept the seller terms to continue.' },
  );
});
```

The schema also applies `addressSchema` to `registeredAddress`, with `apply(s.registeredAddress, addressSchema)`. It is the same idea as `applyEach`, for one object.

**src/app/shared/forms/money-field.ts** (a `FormValueControl`)

```ts
// Shape only — check the Signal Forms guide for your exact version.
import { Component, computed, inject, input, linkedSignal, LOCALE_ID, model, output, signal } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { currencySymbol, formatMoneyPlain, parseMoneyOrNull } from './money';

/**
 * The Signal Forms version of MoneyInput: a value model and a few inputs, no providers,
 * no callbacks. The form binds it with [formField], exactly like a native input.
 */
@Component({
  selector: 'qc-money-field',
  host: { class: 'money-input' },
  template: `
    <span class="money-input__symbol" aria-hidden="true">{{ symbol() }}</span>
    <input
      #box
      type="text"
      inputmode="decimal"
      autocomplete="off"
      [id]="inputId()"
      [value]="text()"
      [disabled]="disabled()"
      [attr.aria-invalid]="invalid() || unreadable()"
      (focus)="focused.set(true)"
      (input)="onInput(box.value)"
      (blur)="onBlur()"
    />
    <span class="money-input__code">{{ currency() }}</span>
    @if (unreadable()) {
      <p class="field-error">We couldn't read that amount. Try 1299,00 or 1299.00.</p>
    }
  `,
})
export class MoneyField implements FormValueControl<number | null> {
  // Required by FormValueControl: the field's value, in minor units.
  readonly value = model<number | null>(null);

  // Optional state the form system passes in, and the touch event it listens for.
  readonly disabled = input(false);
  readonly invalid = input(false);
  readonly touched = input(false);
  readonly touch = output<void>();

  readonly currency = input.required<string>();
  readonly locale = input<string>(inject(LOCALE_ID));
  readonly inputId = input<string>();

  protected readonly focused = signal(false);
  protected readonly unreadable = signal(false);
  protected readonly symbol = computed(() => currencySymbol(this.locale(), this.currency()));

  /**
   * Derived from the value, but writable while typing: a job for linkedSignal.
   * While the user is editing (or their text is unreadable), keep their text exactly.
   */
  protected readonly text = linkedSignal({
    source: () => ({
      value: this.value(),
      editing: this.focused() || this.unreadable(),
      locale: this.locale(),
      currency: this.currency(),
    }),
    computation: (src, previous) =>
      previous && src.editing
        ? previous.value
        : src.value === null
          ? ''
          : formatMoneyPlain(src.value, src.locale, src.currency),
  });

  protected onInput(raw: string): void {
    this.text.set(raw);
    const parsed = parseMoneyOrNull(raw, this.locale(), this.currency());
    const unreadable = parsed !== null && Number.isNaN(parsed);
    this.unreadable.set(unreadable);
    this.value.set(unreadable ? null : parsed);
  }

  protected onBlur(): void {
    this.focused.set(false); // the linked text reformats unless it's unreadable
    this.touch.emit(); // emit on blur, not focus, so touched and debounce('blur') work
  }
}
```

**src/app/sellers/onboarding-signals/seller-onboarding-signals.ts**

```ts
// Shape only — check the Signal Forms guide for your exact version.
import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { apply, form, FormField, FormRoot } from '@angular/forms/signals';
import { HasUnsavedChanges } from '../../core/navigation/unsaved-changes-guard';
import { MoneyField } from '../../shared/forms/money-field';
import { EU_COUNTRIES, SellerOnboardingRequest } from '../onboarding/seller-onboarding.model';
import { normalizeIban, normalizeVat } from '../onboarding/eu-rules';
import { SellerApi } from '../onboarding/seller-api';
import { emptyAddress, emptyOnboarding, SellerOnboardingModel } from './seller-onboarding-model';
import { sellerOnboardingSchema } from './seller-onboarding-schema';

const LOCALES: Record<string, string> = { DE: 'de-DE', FR: 'fr-FR', NL: 'nl-NL', IT: 'it-IT', ES: 'es-ES' };

@Component({
  selector: 'qc-seller-onboarding-signals',
  imports: [FormField, FormRoot, MoneyField],
  templateUrl: './seller-onboarding-signals.html',
})
export class SellerOnboardingSignals implements HasUnsavedChanges {
  private readonly api = inject(SellerApi);
  private readonly router = inject(Router);

  protected readonly countries = EU_COUNTRIES;

  /** The single source of truth. Read it, write it, save drafts of it: it's just a signal. */
  protected readonly model = signal<SellerOnboardingModel>(emptyOnboarding());

  protected readonly f = form(this.model, (s) => apply(s, sellerOnboardingSchema), {
    submission: {
      // Runs only when the form is valid; fields are marked touched first.
      action: async (field) => {
        try {
          const { sellerId } = await this.api.submitOnboarding(toRequest(this.model()));
          await this.router.navigate(['/sellers', sellerId, 'welcome']);
          return undefined; // success
        } catch (error) {
          const problems = validationProblems(error);
          if (!problems) {
            return { kind: 'serverError', message: 'Something went wrong on our side. Please try again.' };
          }
          // Route each server error to its field with fieldTree; unknown paths go to the form.
          const byPath = {
            'store.name': field.store.name,
            'company.vatNumber': field.company.vatNumber,
            'bank.iban': field.bank.iban,
            'bank.bic': field.bank.bic,
          } as const;
          return Object.entries(problems).map(([path, messages]) => {
            const message = messages[0] ?? 'Check this field.';
            const target = byPath[path as keyof typeof byPath];
            return target ? { kind: 'server', message, fieldTree: target } : { kind: 'server', message };
          });
        }
      },
    },
  });

  protected readonly locale = computed(() => LOCALES[this.model().company.country] ?? 'en-IE');

  hasUnsavedChanges(): boolean {
    return this.f().dirty() && !this.f().submitting();
  }

  // Model-first: to add a warehouse, change the data. The field tree follows.
  protected addWarehouse(): void {
    this.model.update((m) =>
      m.warehouses.length >= 5 ? m : { ...m, warehouses: [...m.warehouses, emptyAddress(m.company.country)] },
    );
  }

  protected removeWarehouse(index: number): void {
    this.model.update((m) => ({ ...m, warehouses: m.warehouses.filter((_, i) => i !== index) }));
  }
}

function validationProblems(error: unknown): Record<string, string[]> | null {
  return error instanceof HttpErrorResponse && error.status === 400 && error.error?.errors
    ? (error.error.errors as Record<string, string[]>)
    : null;
}

function toRequest(m: SellerOnboardingModel): SellerOnboardingRequest {
  if (m.company.country === '' || m.firstProduct.priceMinor === null) {
    throw new Error('toRequest called on an invalid model');
  }
  const country = m.company.country;
  const address = (a: SellerOnboardingModel['registeredAddress']) => ({
    line1: a.line1.trim(),
    line2: a.line2.trim(),
    postalCode: a.postalCode.trim().toUpperCase(),
    city: a.city.trim(),
    country: a.country === '' ? country : a.country,
  });
  return {
    store: { name: m.store.name.trim(), slug: m.store.slug, categories: [], description: m.store.description.trim() },
    company: {
      legalName: m.company.legalName.trim(),
      country,
      registrationNumber: '',
      vatNumber: m.company.vatRegistered ? normalizeVat(m.company.vatNumber) : null,
      extra: {},
    },
    registeredAddress: address(m.registeredAddress),
    // Hidden fields keep their values in the model; the mapping decides what to send.
    warehouses: m.shipsFromRegisteredAddress ? [] : m.warehouses.map(address),
    bank: {
      accountHolder: m.bank.accountHolder.trim(),
      iban: normalizeIban(m.bank.iban),
      bic: m.bank.bic.toUpperCase(),
    },
    firstProduct: {
      title: m.firstProduct.title.trim(),
      price: { amountMinor: m.firstProduct.priceMinor, currency: 'EUR' },
      stock: m.firstProduct.stock,
    },
    policies: { ...m.policies },
  };
}
```

(To keep it readable, the core form above leaves out categories, the registration number and the dynamic country fields. They are mapped exactly as in the reactive version.)

**src/app/sellers/onboarding-signals/seller-onboarding-signals.html**

```html
<!-- Shape only — check the Signal Forms guide for your exact version. -->
<form [formRoot]="f" class="onboarding">
  <fieldset>
    <legend>Your store</legend>
    <label for="store-name">Store name</label>
    <input id="store-name" [formField]="f.store.name" autocomplete="organization" />
    @if (f.store.name().pending()) {
      <p class="field-hint" role="status">Checking availability…</p>
    } @else if (f.store.name().touched()) {
      @for (error of f.store.name().errors(); track error.kind) {
        <p class="field-error">{{ error.message }}</p>
      }
    }
  </fieldset>

  <fieldset>
    <legend>Your company</legend>
    <label for="company-country">Country of registration</label>
    <select id="company-country" [formField]="f.company.country">
      <option value="" disabled>Choose a country</option>
      @for (code of countries; track code) {
        <option [value]="code">{{ code }}</option>
      }
    </select>

    <label><input type="checkbox" [formField]="f.company.vatRegistered" /> We are VAT registered</label>
    @if (model().company.vatRegistered) {
      <label for="company-vatNumber">VAT number</label>
      <input id="company-vatNumber" [formField]="f.company.vatNumber" />
      @if (f.company.vatNumber().touched()) {
        @for (error of f.company.vatNumber().errors(); track error.kind) {
          <p class="field-error">{{ error.message }}</p>
        }
      }
    }
  </fieldset>

  <fieldset>
    <legend>Where do you ship from?</legend>
    <label><input type="checkbox" [formField]="f.shipsFromRegisteredAddress" /> We ship from our registered address</label>

    @if (!f.warehouses().hidden()) {
      @for (warehouse of model().warehouses; track $index; let i = $index) {
        <fieldset class="warehouse">
          <legend>Warehouse {{ i + 1 }}</legend>
          <label [for]="'warehouse-' + i + '-line1'">Street and number</label>
          <input [id]="'warehouse-' + i + '-line1'" [formField]="f.warehouses[i].line1" />
          <label [for]="'warehouse-' + i + '-city'">City</label>
          <input [id]="'warehouse-' + i + '-city'" [formField]="f.warehouses[i].city" />
          <button type="button" (click)="removeWarehouse(i)">Remove warehouse {{ i + 1 }}</button>
        </fieldset>
      }
      <button type="button" (click)="addWarehouse()" [disabled]="model().warehouses.length >= 5">Add a warehouse</button>
    }
  </fieldset>

  <fieldset>
    <legend>Your first product</legend>
    <label for="price">Price</label>
    <qc-money-field inputId="price" [formField]="f.firstProduct.priceMinor" currency="EUR" [locale]="locale()" />
    @if (f.firstProduct.priceMinor().touched()) {
      @for (error of f.firstProduct.priceMinor().errors(); track error.kind) {
        <p class="field-error">{{ error.message }}</p>
      }
    }
  </fieldset>

  @if (f().touched() && f().invalid()) {
    <section class="error-summary" role="alert">
      <h2>Please fix these problems</h2>
      <ul>
        @for (error of f().errorSummary(); track $index) {
          <li>{{ error.message }}</li>
        }
      </ul>
    </section>
  }

  <button type="submit" [disabled]="f().submitting()">
    {{ f().submitting() ? 'Submitting…' : 'Submit application' }}
  </button>
</form>
```

> **Key idea:** Compare the two "add a warehouse" methods. Reactive: `this.warehouses.push(createAddressGroup(this.fb, this.country()))`, which builds controls. Signal Forms: `this.model.update(...)`, which changes *data*. The field tree, the validation from `applyEach` and the template all follow the model. That is what "model first" means in practice.

### Migrating without a big bang

**Step 1: a new signal form that keeps a proven reactive control** (`compatForm`)

```ts
// Shape only — check the Signal Forms guide for your exact version.
import { Component, signal } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { FormField } from '@angular/forms/signals';
import { compatForm } from '@angular/forms/signals/compat';
import { ibanValidator } from '../onboarding/seller-validators';

@Component({
  selector: 'qc-bank-details',
  imports: [FormField],
  template: `
    <label for="bank-iban">IBAN</label>
    <input id="bank-iban" [formField]="bank.iban" />
  `,
})
export class BankDetails {
  // The IBAN control has months of production fixes behind it. Keep it as-is for now.
  private readonly ibanControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, ibanValidator],
  });

  protected readonly bankModel = signal({ accountHolder: '', iban: this.ibanControl, bic: '' });
  // Created in a field initializer, so it has an injection context.
  protected readonly bank = compatForm(this.bankModel);
  // this.bank.iban().value() is the plain string; the model itself still holds the FormControl.
}
```

**Step 2: an old reactive form adopts one signal field** (`SignalFormControl`)

```ts
// Shape only — check the Signal Forms guide for your exact version.
import { Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormField, required } from '@angular/forms/signals';
import { SignalFormControl } from '@angular/forms/signals/compat';

@Component({
  selector: 'qc-legacy-store-section',
  imports: [ReactiveFormsModule, FormField],
  template: `
    <form [formGroup]="storeForm">
      <label for="store-name">Store name</label>
      <input id="store-name" [formField]="storeName.fieldTree" />
      <label for="store-slug">Web address</label>
      <input id="store-slug" formControlName="slug" />
    </form>
  `,
})
export class LegacyStoreSection {
  // The migrated leaf: signal-forms rules, living inside a reactive FormGroup.
  protected readonly storeName = new SignalFormControl('', (p) => {
    required(p, { message: 'Choose a store name.' });
  });

  protected readonly storeForm = new FormGroup({
    name: this.storeName,
    slug: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  // storeForm.patchValue({ name: 'Elektro Haus Berlin' }) updates the signal side too.
}
```

The order in which QuickCart moves over:

1. New forms use Signal Forms from the first day.
2. Then single fields of old forms, with `SignalFormControl`.
3. Then whole sections, with `compatForm`.
4. Finally, remove the compat layer when a form has no reactive parts left.

### Production guardrails

"Which checks can I skip, because the form does them already?" Vivek asks.

"None," you say. "The form helps the seller. Your API protects the shop."

- [ ] Every reactive form is **typed** and built with `NonNullableFormBuilder`, with no `any` and no `Untyped*` left in new code.
- [ ] Data for the API is built by **one clear mapping function** from `getRawValue()` (reactive) or from the model (Signal Forms). Never `this.http.post(url, form.value)`.
- [ ] **Money is whole minor units plus a currency.** Users enter it through a money control that knows the locale. It has a sensible `max` that catches decimal separator mistakes.
- [ ] Async validators **wait for a pause and can be cancelled** (timer plus `switchMap`, or `validateHttp` with `debounce`). They **complete**, and they **allow on network errors**. The server checks again on submit.
- [ ] Expensive or noisy validation uses `updateOn: 'blur'` (reactive) or `debounce(path, 'blur')` (Signal Forms).
- [ ] Cross-field rules are on the group (reactive) or use `valueOf` (Signal Forms), and their errors are shown next to the right field.
- [ ] Errors appear after touch or submit, one simple message for each field, linked with `aria-describedby`, plus a **list of errors** that moves the cursor.
- [ ] Validation errors from the server (`ValidationProblemDetails`) are placed back on fields, with an agreed format for paths.
- [ ] In zoneless apps, the template reads **signals built from `events`** (or Signal Forms state), not form properties that change outside template events.
- [ ] Custom inputs implement **either** `ControlValueAccessor` (plus `Validator` when needed) **or** `FormValueControl`, never both, and report "touched" when the user leaves.
- [ ] Dynamic sections use a fixed list of field types and validators, config comes only from your own API, and the server checks the same rules.
- [ ] Long forms have `canDeactivate`, `beforeunload` and a local draft ([Chapter 7](#ng-routing)). The form is marked pristine after a successful submit.
- [ ] Validation rules (VAT, IBAN, reading money) are **pure functions with unit tests** for every supported locale ([Chapter 14](#ng-testing)).

## War stories

In all three stories, the sellers did nothing wrong. They typed, and the form answered badly.

> [!CAUTION]
> A comma and a dot mean different things in different countries. Parse money carefully and set a maximum.

> **Production war story:** *The German decimal point that made a price 100 times bigger.* The first MoneyInput only knew the separators of its own locale. A seller in Hamburg, with the German locale, typed "1299.00" in the English style. The parser removed the "group separator" and read 129,900 euros. A `max` validator had been added "just in case", with a limit of €100,000 at the time (today's code allows up to €5,000,000). It rejected the price with "That's higher than we allow. Check the decimal separator", and the seller fixed it in two seconds. **Lesson:** reading money needs a rule for unclear cases (a single separator followed by one or two digits is a decimal point) *and* a maximum limit. Use both protections.

> **Production war story:** *The form that waited for ever.* A team wrote an async validator that returned `control.valueChanges.pipe(debounceTime(300), switchMap(...))`. It looked clever. But `valueChanges` never ends, so the validator's Observable never completed. The control stayed `PENDING` for ever, and the Submit button (disabled while pending) never came back. This is a well-known trap in reactive forms. **Lesson:** an async validator must return an Observable that **completes**. Use `timer(...)` plus `switchMap` to an HTTP call, which completes by itself, or add `take(1)` / `first()`.

> **Production war story:** *Red from the first second.* The first new design showed every validation error as soon as the page loaded. There were 31 red messages before the seller had typed a letter. Simran's recordings of sessions showed sellers scrolling to the bottom, seeing a wall of red, and leaving. Then errors showed only after a field is touched, plus a list of errors on submit. Completion rose from 17% to 64% within a month (together with the money and VAT fixes). **Lesson:** the timing of validation is part of user experience, not just a technical detail. Test it with real people.

## Interview corner

Begin each answer with what the seller sees on the screen. Then explain your fix.

**Q: Why is `form.value` typed as `Partial` in typed reactive forms, and what do you use instead?**
Disabled controls are left out of `value`, so any field may be missing. Use `getRawValue()` when you need every value, including disabled ones. Convert it to your API type with a clear function. Mention `nonNullable` and `NonNullableFormBuilder` for controls that should reset to their starting value and not to `null`. More in the [Tier 1 bank](#ng-interview-tier1).

**Q: Write an async validator for "username taken" that does not flood the API with requests.**
Return `timer(400).pipe(switchMap(() => api.check(value)), map(...), catchError(() => of(null)))`. When the value changes, Angular unsubscribes from the previous run. So the timer works as a debounce, and requests on their way are cancelled, which also removes wrong-order answers. The Observable must complete. Async validators only run when sync validators pass. Think about `updateOn: 'blur'`. In Signal Forms, use `validateHttp` with a `debounce` option. This is a popular [live coding task](#ng-interview-practical).

**Q: Explain `ControlValueAccessor` step by step.**
It has four methods: `writeValue` (form to view), `registerOnChange` and `registerOnTouched` (save the callbacks that the view calls), and `setDisabledState`. Register it with `NG_VALUE_ACCESSOR`, `useExisting` plus `forwardRef`, and `multi: true`. Add `Validator` with `NG_VALIDATORS` for errors that only the control can see. In zoneless apps, keep the control's internal display state in signals, so `writeValue` updates the view. The Signal Forms option is `FormValueControl` with a `value` model. More questions in the [Tier 2 bank](#ng-interview-tier2).

**Q: Reactive forms or Signal Forms for a new enterprise app on Angular 22?**
Use Signal Forms for new forms. The model comes first and they use signals. Async validation, submitting and server errors are built in, and there are no zoneless traps. Keep existing reactive forms, typed. Move them step by step with `compatForm` and `SignalFormControl` when you next change them. Use template-driven only for tiny forms. Be ready to discuss how well the team knows each one, library support and the cost of rewriting everything at once. The architecture side is in the [Tier 3 bank](#ng-interview-tier3).

**Q: An error message doesn't appear after an async validator finishes, but only in the zoneless build. Why?**
In a zoneless app, changes made by code do not start change detection, and the result of an async validator arrives outside any template event. The input itself updates, but template expressions that read `control.errors` do not. Fix it by building signals from `control.events` (or calling `markForCheck`), or use Signal Forms, whose state is signals.

## Check your understanding

1. Why did 112 payout records arrive with no country?

<details><summary>Answer</summary>

The country control was disabled after the VAT number was checked, and `form.value` leaves out disabled controls. `getRawValue()` plus one clear mapping function fixes it.

</details>

2. An async validator returns `control.valueChanges.pipe(debounceTime(300), switchMap(check))`. What happens to the control?

<details><summary>Answer</summary>

It stays `PENDING` for ever. `valueChanges` never completes, so the validator's Observable never completes. Use `timer(300)` plus `switchMap` to an HTTP call that completes.

</details>

3. A German seller types "1.299". What should the price be, and which rule decides?

<details><summary>Answer</summary>

€1,299.00 (129900 minor units). There is no decimal separator of this locale. The last separator is followed by three digits, more than the two of EUR, so it is treated as a group separator.

</details>

4. What goes wrong if a custom input calls `onChange` inside `writeValue`?

<details><summary>Answer</summary>

The form thinks that the user changed the value during loading. So it is marked dirty, and guards and "unsaved changes" warnings appear on a form that nobody touched.

</details>

5. In a zoneless app, an error message doesn't appear after an async check finishes. Where do you look first?

<details><summary>Answer</summary>

At what the template reads. Form properties like `control.errors` do not start change detection when they change outside a template event. Read signals built from `control.events`, as `FieldErrors` does, or use Signal Forms.

</details>

6. A new form with 12 fields in an Angular 22 app, and a 2-year-old reactive form that works. Which system for each?

<details><summary>Answer</summary>

Signal Forms for the new one. Keep the old one reactive and typed, and move it section by section with `compatForm` and `SignalFormControl` when you next need to change it.

</details>

## Key takeaways

1. **Typed forms make wrong types impossible.** A `FormControl<number | null>` cannot hold "1,299.00".
2. **`value` drops disabled controls; `getRawValue()` does not.** Build data for the API with one clear mapping function.
3. **Money is whole minor units plus a currency.** Read it with the separators from `Intl.NumberFormat`, with a rule for unclear cases and a maximum limit.
4. **Async validators: `timer` plus `switchMap`, they complete, and they allow on error.** Because Angular unsubscribes when the value changes, debouncing and cancelling happen for you.
5. **Cross-field rules belong on the group** (reactive) or use `valueOf` (Signal Forms). Conditional rules in reactive forms are enable and disable.
6. **Show errors after touch, one message for each field, with a list on submit.** Timing is part of user experience.
7. **`control.events` is the one stream for value, status, touched, pristine, submit and reset.** Turn it into signals for zoneless templates.
8. **`ControlValueAccessor` is a translator.** `FormValueControl` is the shorter version built on signals. Never use both on one component.
9. **Make only the parts that differ dynamic**, with a fixed list of options and checks on the server.
10. **Signal Forms start from the model and are stable in v22.** Your model is the truth, and rules attach to paths. `submit()` handles touched state, validity and server errors. Migrate with `compatForm` and `SignalFormControl`, not all at once.

Next: the sign-up form can finally be sent, and Vivek's API starts to return 401 errors (not logged in) in groups of fourteen. Go to [Chapter 9: HTTP, interceptors and security](#ng-http).

## Next steps

- [Chapter 9 · HTTP, interceptors and security](#ng-http)
- [Chapter 13 · Accessibility, internationalisation and design systems](#ng-a11y-i18n)

## Sources

- angular.dev: [Forms overview](https://angular.dev/guide/forms)
- angular.dev: [Reactive forms](https://angular.dev/guide/forms/reactive-forms) (including unified control state change events)
- angular.dev: [Typed forms](https://angular.dev/guide/forms/typed-forms)
- angular.dev: [Validating form input](https://angular.dev/guide/forms/form-validation)
- angular.dev: [Building dynamic forms](https://angular.dev/guide/forms/dynamic-forms)
- angular.dev API: [ControlValueAccessor](https://angular.dev/api/forms/ControlValueAccessor)
- angular.dev: [Signal Forms overview](https://angular.dev/guide/forms/signals/overview)
- angular.dev Signal Forms guides: [Validation](https://angular.dev/guide/forms/signals/validation), [Async operations](https://angular.dev/guide/forms/signals/async-operations), [Cross-field logic](https://angular.dev/guide/forms/signals/cross-field-logic), [Form logic](https://angular.dev/guide/forms/signals/form-logic), [Schemas](https://angular.dev/guide/forms/signals/schemas), [Field state management](https://angular.dev/guide/forms/signals/field-state-management), [Form submission](https://angular.dev/guide/forms/signals/form-submission), [Custom controls](https://angular.dev/guide/forms/signals/custom-controls) and [Migrating from reactive forms](https://angular.dev/guide/forms/signals/migration)
- RxJS documentation: [switchMap](https://rxjs.dev/api/operators/switchMap) and [timer](https://rxjs.dev/api/index/function/timer)
- MDN: [Intl.NumberFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat) and [Intl.NumberFormat.prototype.formatToParts()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/formatToParts)
- MDN: [inputmode](https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/inputmode)
- W3C WAI: [Forms tutorial](https://www.w3.org/WAI/tutorials/forms/) (labels, instructions, validation and notifications)
- Standard Schema: [standardschema.dev](https://standardschema.dev)
- European Commission: [VIES VAT number validation](https://ec.europa.eu/taxation_customs/vies/)
- Microsoft Learn: [Handle errors in ASP.NET Core controller-based web APIs](https://learn.microsoft.com/aspnet/core/web-api/handle-errors) (ProblemDetails and validation responses)
