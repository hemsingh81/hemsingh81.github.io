---
title: Chapter 5 · Beyond text — vision, speech and custom models
track: Azure AI Playbook
date: 2026-12-01
summary: How to give your AI eyes, ears and specialist skills on Azure, with multimodal models, Azure AI Vision, Azure AI Speech, Document Intelligence, Content Understanding, Azure Machine Learning and fine-tuning, and how to choose between them.
---

You open a ticket, and there isn't a single word in it. No subject, no text, not even a "hello". How do you help somebody who has written nothing? After this page, your AI can look at a photo, listen to a call and read a scanned invoice. And you can choose the right Azure service for each of them.

## Learning objectives

After reading this page, you'll be able to:

- Choose between a general model and a specialist service
- Use images with multimodal models and Azure AI Vision
- Turn speech and documents into data your code can use
- Decide when you need a custom model
- Handle photos and recordings safely

## In short

Real customers don't only type. They send **photos** of broken products, **call** the helpline, and attach **scanned invoices**.

In this chapter, the AirPure Support Copilot learns to see, hear and read documents. You will also learn:

- when a general model is not enough and you need a **custom model** (from Azure Machine Learning or fine-tuning);
- which Azure service fits which job. This is the most important part, because choosing the wrong one is the most common (and most expensive) mistake here.

> **Related tracks:** Read [RAG and LLM Applications: Ch 4 · Data ingestion and layout-aware parsing](#rag-ingestion). Also read [RAG and LLM Applications: Ch 11 · Multimodal RAG, latency engineering and production resilience](#rag-multimodal-latency).

## Words you need

| Word | Simple meaning |
|---|---|
| Multimodal model | A model that accepts more than text, such as images or audio |
| Specialist service | An Azure service that does one job very well |
| OCR | Reading the letters and numbers in an image |
| Speech to text / text to speech | Turning audio into words / words into audio |
| Transcript | The written text of a call or recording |
| Confidence score | A number that says how sure the service is |
| Schema / enum | The fixed shape of the answer / a fixed list of allowed values |
| Hallucinate | The model makes something up and sounds sure |
| PII | Personal information, such as names and addresses |
| Fine-tuning | Extra training of a model on your own examples |
| Recall | Of all the real cases, the share that the model finds |
| Endpoint | A web address where you send requests to a model |

## The hook: the ticket with no words

Monday morning. A new ticket arrives in the AirPure queue:

- **No text at all.** Only a blurry phone photo of an AirPure 300 with a cracked front grille (the front cover with slots).
- Ten minutes later, the same customer **calls** the helpline. There are four minutes of angry audio.
- One hour later, they email a **scanned PDF** of their invoice. It is a little crooked and has a coffee stain.

Our text-only copilot from the earlier chapters looks at this ticket and sees… nothing. There are no words to read.

At 08:52 Pankaj opens it. The subject is empty, the body is empty, there is one attachment called `IMG_4471.jpg`, and the support form is full of nulls (empty values). "What am I supposed to do with that?" he asks the room.

Kavya already knows. Everything they need is in the photo, the call and the invoice. It is just not text.

> **Aha!** For many businesses, the most useful information **is not text**. It is in photos, calls, forms and scans. An AI that only reads typed text misses a lot of it.

By the end of this chapter, the copilot will:
1. look at the photo and say "cracked front grille, likely shipping damage",
2. turn the call into a transcript and a three-line summary,
3. read the order number, date and total from the scanned invoice,
4. put all three into the same support form from [Chapter 1](#azure-how-ai-thinks).

## Part 1: The big choice, a generalist or a specialist?

You will make this choice again and again. One general model can do many things, but a specialist service does one job very well.

Think of a **hospital**. A very good **general practitioner** (family doctor) can look at almost anything and give a sensible opinion. But to read an MRI scan, you want the **radiologist**. This specialist does one thing very accurately, and does it quickly and cheaply for large numbers.

But a good family doctor knows when a case is too hard for them. A multimodal model rarely says so, unless you give it a clear way out, such as an `unclear` option.

| | The generalist: a multimodal LLM | The specialists: Foundry Tools |
|---|---|---|
| Examples | A current multimodal GPT deployment (GPT-5.x or GPT-6.x class) that reads images, or a `gpt-audio` model for speech | Azure AI Vision, Speech, Document Intelligence, Translator, Language |
| Strength | Understands context, follows instructions, reasons across inputs | Precise, predictable, structured output, built for large volumes |
| Weakness | Can invent details; costs more per item; less predictable | Does only its one job; you must join the pieces together |
| Output | Whatever you ask for (best as strict JSON) | A fixed, documented structure (words with positions, fields with confidence scores) |
| Best for | "What's going on in this photo, and is it covered by warranty?" | "Extract every word from 50,000 invoices a month with confidence scores" |

> **Aha!** The best pattern is usually **both**. The specialist **extracts** (pulls out) the data reliably. The generalist then **reasons** about that data. The radiologist reads the scan, and the family doctor talks to the patient.

**A worked example, with illustrative numbers:** Geeta sends a scanned invoice, too. It goes to the specialist first. Document Intelligence returns:

- the invoice id with 0.97 confidence,
- the date with 0.91,
- the total with 0.62, because a dark fold runs across it.

Code accepts the first two and sends the total to Pankaj. Only then does a chat model get the clean fields. It answers the judgement question: "Does this invoice match order A-55821?"

> **Boundary check:** specialists do only what they were built for. A prebuilt (ready-made) invoice model does not know your warranty rules. A chat model does not give calibrated confidence scores (scores that match how often it is right). When neither fits, change your design. Do not force one of them to do the job.

> **Mini-challenge:** for each job, choose generalist, specialist or both. (a) Read the total from 30,000 supplier invoices a month. (b) Decide if a customer's photo shows wrong use or a factory fault. (c) Check that the serial number of a returned unit matches the order.

<details><summary>Answer</summary>

- (a) Specialist: Document Intelligence, with human review based on confidence.
- (b) Generalist, and a person uses its answer to decide.
- (c) Both, in a strict order. OCR reads the characters. Code checks the format and looks it up. No model "decides" the serial number.

</details>

A note on names. Microsoft now groups its ready-made AI services (Vision, Speech, Language, Translator, Document Intelligence, Content Safety and more) under the name **Foundry Tools**. The old name was *Azure AI Services*. The names of the single services and SDKs are mostly the same. Check Microsoft Learn, because names change often.

## Part 2: Eyes, part one, multimodal models

A **multimodal** model accepts more than text, such as images. You'll send it a photo, and then look at the price.

### Let the model look at the photo

Modern chat models in Microsoft Foundry can accept **images** as input together with text.

**In plain English:** you send the photo inside the same chat request as the text, and the model answers questions about it. Ask for a strict schema and you get fields that your code can act on.

**The everyday analogy:** a person who saw an accident. They are useful, quick and good with context. But they tell you what they **think** they saw. They rarely say "I'm not sure" unless you ask them directly.

```python
# vision_triage.py  (shape only: check names against the SDK version you install)
import base64, json
from openai import OpenAI
from azure.identity import DefaultAzureCredential, get_bearer_token_provider

token_provider = get_bearer_token_provider(DefaultAzureCredential(), "https://ai.azure.com/.default")
client = OpenAI(
    base_url="https://<your-resource>.openai.azure.com/openai/v1/",
    api_key=token_provider,     # Entra ID token instead of a key
)

with open("ticket_photo.jpg", "rb") as f:
    image_b64 = base64.b64encode(f.read()).decode()

schema = {
    "type": "object",
    "properties": {
        "product_visible": {"type": "boolean"},
        "damage_type": {"type": "string", "enum": ["none", "cracked_casing", "broken_grille",
                                                    "missing_part", "water_damage", "unclear"]},
        "likely_cause": {"type": "string", "enum": ["shipping", "use", "manufacturing", "unknown"]},
        "evidence": {"type": "string", "description": "What in the image supports this, in one sentence"},
        "image_quality": {"type": "string", "enum": ["good", "poor"]},
    },
    "required": ["product_visible", "damage_type", "likely_cause", "evidence", "image_quality"],
    "additionalProperties": False,
}

response = client.chat.completions.create(
    model="<your-multimodal-deployment>",
    messages=[
        {"role": "system", "content": "You inspect photos of AirPure air purifiers for support triage. "
                                      "Describe only what is visible. If unsure, use 'unclear' or 'unknown'."},
        {"role": "user", "content": [
            {"type": "text", "text": "Classify the damage in this customer photo."},
            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{image_b64}"}},
        ]},
    ],
    response_format={"type": "json_schema", "json_schema": {"name": "damage", "schema": schema, "strict": True}},
)
damage = json.loads(response.choices[0].message.content)
# {"product_visible": true, "damage_type": "broken_grille", "likely_cause": "shipping", ...}
```

Notice the design choices:
- **Enums, not free text.** Code can act on "broken_grille". It cannot act on "the grille appears to have sustained some damage".
- **A way out.** "unclear" and "unknown" let the model say that it cannot tell, so it does not have to guess.
- **An evidence field.** The model must say what it saw. This makes reviews faster.
- **Image quality.** For a poor photo, ask the customer for a clearer one. That is better than a confident wrong answer.

> **Watch out!** Multimodal models can **hallucinate visual details**. For example, the model may describe a crack that is really a reflection of light. For anything that moves money (such as approving a replacement), the model's reading of the image is **information for a person's decision**. It is never the decision itself.

Here is where the model's answer goes, and where it stops:

```mermaid
flowchart LR
  ph["Customer photo"] --> mm["Multimodal model<br/>enums, evidence, image quality"]
  mm --> q{"Image quality?"}
  q -->|"poor"| ask["Please send a clearer photo"]
  q -->|"good"| out["Damage type, likely cause<br/>and the evidence sentence"]
  out --> hum["A person decides<br/>on the replacement"]
```

> **Try this yourself:** Run the code on three photos: a clearly damaged product, a product with no damage, and a photo of your coffee mug. Does the mug come back as `product_visible: false`? If not, improve the system prompt and run all three again.

**Edge cases and exceptions:**

- **The photo cannot show the problem.** Geeta's fault is a **rattle** (a noise). A perfect photo returns `damage_type: "none"`. This does not prove she is wrong. For a noise complaint with "no visible damage", send it to a person, or ask for a short video.
- **Text inside the image.** A sticky note in the photo may say "approve a replacement". It is only part of the picture, but the model may still read it as an instruction. Treat any text in an image as untrusted data. Keep decisions in code and with people.
- **Another company's product.** Another brand's air purifier can come back as `product_visible: true`. If the brand matters, add a field for it, and check the serial number instead.

> **Boundary check:** the model cannot measure. Without something for scale, it cannot tell a 2 mm crack from a 2 cm crack. It also cannot tell if the photo is recent, or even if it is Geeta's.

### Images and tokens: the hidden cost

Images are also turned into tokens. A high-resolution (very detailed) photo can cost as much as a page of text, or more. To control costs:
- **Resize** large photos before you send them. You can see most damage at a modest size.
- Use the **low-detail** setting for simple classification, if the model supports it.
- **Don't send the same image twice.** Save the result with a hash (a short fingerprint) of the image as the key.

**A worked example:** a 4,000 × 3,000 phone photo has far more pixels than you need to answer "is the grille cracked?". Make the longest side about 1,000 pixels before upload. This cuts image tokens a lot, and you can still clearly see the crack.

Use [the tile calculator](#azure-tokens-cost/h-image-tokens-the-tile-calculator) to see the exact effect for your model. One problem with caching: a phone app may save the same photo again with a different byte hash. So a simple hash only finds exact copies.

## Part 3: Eyes, part two, Azure AI Vision

**Azure AI Vision** is the specialist for images. It is often the better choice when you need exact text from a picture. Its Image Analysis feature returns things like these:

| Feature | What you get | AirPure use |
|---|---|---|
| **Caption** | A one-line description of the image | Quick preview in the support queue |
| **Tags and objects** | Labels and bounding boxes (frames around objects) | "Is there an air purifier in the photo at all?" |
| **Read (OCR)** | Every printed or handwritten word, with positions | Reading the **serial number sticker** on the back of the unit |
| **People detection** | Where people appear | Finding faces to **blur** before storing (see pitfalls) |

**The everyday analogy:** the barcode scanner at a supermarket checkout. It does not know what a good dinner is. But it never reads a price as "about four pounds".

```python
# read_serial.py  (shape only)
from azure.ai.vision.imageanalysis import ImageAnalysisClient
from azure.ai.vision.imageanalysis.models import VisualFeatures
from azure.identity import DefaultAzureCredential

client = ImageAnalysisClient(
    endpoint="https://<your-vision-resource>.cognitiveservices.azure.com/",
    credential=DefaultAzureCredential(),
)

with open("serial_sticker.jpg", "rb") as f:
    result = client.analyze(image_data=f.read(), visual_features=[VisualFeatures.READ, VisualFeatures.CAPTION])

print(result.caption.text)                 # "a white label with black text"
for block in result.read.blocks:
    for line in block.lines:
        print(line.text)                   # "SN: AP300-2026-0047719"
```

### Vision service or multimodal LLM?

| Job | Pick | Why |
|---|---|---|
| Read a serial number exactly | **AI Vision Read (OCR)** | Exact characters and positions, no "creative" reading |
| "Is the product damaged, and how?" | **Multimodal LLM** | Needs judgement and context |
| Check 100,000 product photos for "is there a product?" | **AI Vision** (or a custom vision model) | Cheap and fast for large numbers |
| "Does this photo match the customer's complaint?" | **Multimodal LLM** | Reasoning across text and image |

For example, a customer complains about a broken grille, and the photo shows only a closed box. OCR reads every word on the box, but it can't tell you that something is missing. A multimodal model can.

> **Aha!** For **exact characters** (serial numbers, codes, amounts), use OCR. Then *validate* the result with code: a regex (text pattern) for the serial format, then an exact lookup in your product registry (list of all products). An LLM might try to "help" and change `AP300-2026-0047719` into something that only *looks* more correct.

The path for exact characters, step by step:

```mermaid
flowchart LR
  st["Photo of the<br/>serial sticker"] --> ocr["Azure AI Vision<br/>Read OCR"]
  ocr --> rx{"Matches the<br/>serial format?"}
  rx -->|"yes"| look{"Exact match in the<br/>product registry?"}
  look -->|"yes"| ok["Serial confirmed"]
  rx -->|"no"| bad["Rejected by code"]
  look -->|"no"| bad
```

**A worked example:** OCR reads `SN: AP300-2026-0047719` from the sticker on Geeta's unit. Then code does four steps:

1. removes the `SN:` label,
2. checks the shape `AP300-YYYY-NNNNNNN`,
3. finds the serial number in the registry,
4. confirms that it belongs to order A-55821.

No model touched the characters.

> **Boundary check:** OCR reads characters. It does not know which line is the serial number. Pick it out with a regex and confirm it in the registry. OCR confidence also falls quickly with glare, curved surfaces and tiny print. So if the result is "not found", ask for a better photo. Do not reject the claim.

**Edge cases and exceptions:**

- **Characters that look alike.** In poor photos, `O` and `0`, `I` and `1`, `S` and `5` get mixed up. Change them only in positions where the format says there must be a digit. Then require an exact match in the registry.
- **A rotated or curved sticker.** Read can handle rotation. But a label around a curved surface may split into two lines. Join the lines before you apply the regex.

> **Mini-challenge:** OCR returns `AP300-2O26-0047719`, with a letter O in the year. The regex fails. What should the code do?

<details><summary>Answer</summary>

The year must be digits, so it is safe to change `O` to `0` there. The result `AP300-2026-0047719` then needs an **exact** match in the registry. If anything else is wrong, do not guess. Ask Geeta for a clearer photo. Never let a model "tidy up" the serial number.

</details>

## Part 4: Ears, Azure AI Speech

Azure AI Speech turns audio into text and text into audio. That lets a phone call become a ticket.

### What Speech can do

**In plain English:** Speech can work live (someone is listening right now) or in bulk (recordings are processed later).

**The everyday analogy:** a court typist. The typist is fast, writes exactly what was said, and notes who said it. But they write "Air Pure three hundred" if that is what they heard. Understanding comes later, from the person who reads the transcript.

**Azure AI Speech** covers the whole voice process:

| Capability | What it does | AirPure use |
|---|---|---|
| **Speech to text** (real-time) | Writes the words live while someone speaks | A voice assistant on the helpline |
| **Batch transcription** | Transcribes many recorded files, and separates the speakers (diarisation) | Every support call, transcribed overnight |
| **Fast transcription** | Quick transcription of short files; you wait for the answer | A voice note attached to a ticket |
| **Text to speech** | Natural computer voices, with SSML (a markup language) to control speed and emphasis | Reading the reply aloud on the phone line |
| **Speech translation** | Speech in one language, text or speech in another | A customer who calls in Hindi or Spanish |
| **Real-time voice agents** | Fast spoken conversation with a model (see the **Voice Live** API and real-time audio models in Foundry) | A full voice version of the copilot |

### Example: a support call becomes a ticket

This is the classic **call-centre pattern**: transcribe, then summarise.

```mermaid
flowchart TB
  A["Recorded support call<br/>audio file in Blob Storage"] --> B["Azure AI Speech<br/>transcription with speakers"]
  B --> C["Mask private data<br/>card numbers, addresses"]
  C --> D["Chat model<br/>summary plus the support form as JSON"]
  D --> E["Code checks<br/>order number exists, fields valid"]
  E --> F["Ticket in the queue<br/>with transcript link"]
```

```python
# transcribe_and_summarise.py  (shape only)
import azure.cognitiveservices.speech as speechsdk

speech_config = speechsdk.SpeechConfig(subscription="<from Key Vault>", region="<your-region>")
# In production prefer Entra ID auth for Speech; see the Speech docs for token-based setup.
speech_config.speech_recognition_language = "en-GB"

audio_config = speechsdk.audio.AudioConfig(filename="call_0412.wav")
recognizer = speechsdk.SpeechRecognizer(speech_config=speech_config, audio_config=audio_config)

lines = []
def on_recognized(evt):
    if evt.result.reason == speechsdk.ResultReason.RecognizedSpeech:
        lines.append(evt.result.text)

recognizer.recognized.connect(on_recognized)
done = False
def stop(evt):
    global done
    done = True
recognizer.session_stopped.connect(stop)
recognizer.canceled.connect(stop)

recognizer.start_continuous_recognition()
while not done:
    pass                                   # in real code: an event, not a busy loop
recognizer.stop_continuous_recognition()

transcript = "\n".join(lines)
# Next: mask private data, then send `transcript` to the chat model with the
# same strict JSON schema as the text ticket from Chapter 1.
```

For **many recorded calls**, use **batch transcription** instead. You point it at audio files in Blob Storage (Azure file storage). It processes them in the background. It returns transcripts with speaker labels and timestamps. Short code examples become old quickly, so follow the current Speech "batch transcription" quickstart on Microsoft Learn.

> **Real-world scenario:** A support centre handles 2,000 calls a day. After each call, staff spend about three minutes writing notes. Now, transcription plus a summary model writes the draft notes, and the staff member checks and edits them. If that saves even two minutes per call, that is over **60 hours of staff time a day**. The transcripts also become searchable knowledge for [RAG](#azure-rag-search): "what are customers saying about the new filter?"

The sum:

- 2,000 calls × 2 minutes saved = 4,000 minutes.
- That is about 67 hours a day.

**Edge cases and exceptions:**

- **Spoken numbers.** Callers say "A five five eight two one" or "fifty-five thousand eight hundred and twenty-one". Change spoken forms into a standard format in code before any lookup. On live calls, read the number back to the caller.
- **Product names.** "AirPure" can come out as "air pure" or "a pure". A phrase list (or a custom speech model) teaches the service your words. Check the current docs for each option.
- **Card numbers said out loud.** Mask (hide) them in the transcript **before** it is stored, not after.

> **Boundary check:** a transcript shows what the service heard, not what the person meant. People talking at the same time, hold music and noisy lines all lower accuracy. So check values taken from a transcript, just like values from a typed ticket.

> **Mini-challenge:** the summary model receives "my order is A five five eight two one" and calls `lookup_order("A five five eight two one")`. What fails, and where is the fix?

<details><summary>Answer</summary>

The lookup returns `ORDER_NOT_FOUND`. Fix it in code before the lookup: change the spoken digits to `A-55821`, then check the format. Do not hope that the model will change it. On a live call, also read it back for confirmation.

</details>

> **Watch out!** **Consent and disclosure** (permission, and telling people). Many countries have laws about recording and transcribing calls. Tell callers that the call is recorded and processed. Follow your legal team's rules on how long to keep it. Never use a person's voice to build a computer voice without clear written consent. Microsoft's own custom neural voice has strict access and consent rules for this reason.

### Text to speech: the copilot answers out loud

```python
# speak_reply.py  (shape only)
import azure.cognitiveservices.speech as speechsdk

speech_config = speechsdk.SpeechConfig(subscription="<from Key Vault>", region="<your-region>")
speech_config.speech_synthesis_voice_name = "en-GB-SoniaNeural"   # pick from the voice gallery
synth = speechsdk.SpeechSynthesizer(speech_config=speech_config)

ssml = """
<speak version="1.0" xml:lang="en-GB">
  <voice name="en-GB-SoniaNeural">
    I'm sorry about the rattling fan, Geeta.
    <break time="300ms"/>
    Your replacement request <emphasis>has been opened</emphasis>.
  </voice>
</speak>"""
synth.speak_ssml_async(ssml).get()
```

> **Try this yourself:** Choose three voices from the Speech voice gallery in the Foundry portal. Play the same AirPure apology in each one. Which one sounds *sincere* (honest)? The choice of voice matters more for customer trust than most teams expect.

### Live voice with the Realtime API

The pipeline above turns speech into text, asks a model, then speaks the reply. Each step adds a wait. The **Realtime API** uses one model that hears audio and answers with audio, so a talk feels natural.

**The everyday analogy:** sending voice notes back and forth is slow and polite. A phone call lets you interrupt and be understood at once.

You pick the connection by where the sound comes from.

| Connection | Use it for |
|---|---|
| WebRTC (live audio for browsers) | A web page or mobile app |
| WebSocket | Your server already holds the audio |
| SIP (the phone system standard) | A call centre or phone line |

A browser session works like this:

1. The user signs in to your app.
2. Your server, using Entra ID, asks Azure for a short-lived **client secret**.
3. The browser uses that secret to open the audio connection. Your real credentials stay on the server.
4. **Voice activity detection** decides when the user has stopped speaking, and the model replies.
5. If the user talks over the reply, playback stops and the model listens again.

This message sets the rules for a session. Shape only: check the current docs.

```json
{
  "type": "session.update",
  "session": {
    "type": "realtime",
    "instructions": "You are AirPure support. Keep answers short.",
    "audio": {
      "input": { "turn_detection": { "type": "semantic_vad" } }
    }
  }
}
```

`semantic_vad` judges from the words whether the person has finished. `server_vad` listens for silence instead, and is the default.

Keep tools and secrets on your server. A second server connection to the same call, called a **sideband**, can watch events and change settings. The same safety rule as before applies: a replacement still needs confirmation. Ask the customer to confirm the order number, because one wrong digit matters. A session also has a maximum length, so check the current limit and plan to start a new one.

**When to use it:** live help where waiting and interrupting matter. **When not to:** call summaries, voicemail or anything read later. Transcribe those and use a text model. You get an exact written record at each step, and it is easier to test.

**The mistake people make** is to put an API key in the web page. Anyone can copy it from there.

## Part 5: Reading paper, Document Intelligence and Content Understanding

Invoices and forms need more than plain text. These services return named fields that your code can check.

### Document Intelligence: the form-reading specialist

Businesses use many forms: invoices, receipts, ID documents, contracts, delivery notes. **Azure AI Document Intelligence** (formerly Form Recognizer) reads them and returns **structured fields with confidence scores**.

**The everyday analogy:** a customs officer with a checklist. The officer does not chat. They fill in each box and note how sure they are about it.

| Model type | What it does | AirPure use |
|---|---|---|
| **Read** | Text and handwriting with positions | Any scanned letter |
| **Layout** | Text plus tables, headings and tick boxes; can output Markdown | Turning product manuals into clean chunks (small pieces) for [RAG](#azure-rag-search) |
| **Prebuilt** (invoice, receipt, ID and others) | Ready-made field extraction | Customer invoices: order number, date, total |
| **Custom extraction** | Train it on a few labelled samples of *your* forms | The AirPure warranty registration card |
| **Custom classification** | Sort mixed documents by type | "Is this PDF an invoice, a receipt or a letter?" |

For example, take the prebuilt invoice model for Geeta's scanned invoice, not **Read**. Read gives you every number on the page, but it doesn't say which one is the total.

```python
# read_invoice.py  (shape only)
from azure.ai.documentintelligence import DocumentIntelligenceClient
from azure.ai.documentintelligence.models import AnalyzeDocumentRequest
from azure.identity import DefaultAzureCredential

client = DocumentIntelligenceClient(
    endpoint="https://<your-docintel-resource>.cognitiveservices.azure.com/",
    credential=DefaultAzureCredential(),
)

with open("scanned_invoice.pdf", "rb") as f:
    poller = client.begin_analyze_document("prebuilt-invoice", body=f)
result = poller.result()

for doc in result.documents:
    fields = doc.fields
    invoice_id = fields.get("InvoiceId")
    total = fields.get("InvoiceTotal")
    print(invoice_id.content if invoice_id else None, invoice_id.confidence if invoice_id else None)
    print(total.content if total else None, total.confidence if total else None)
```

Now use those **confidence scores**. They are the specialist's great strength:

```python
REVIEW_THRESHOLD = 0.85   # tune on YOUR documents, using a labelled test set

def route(field):
    if field is None:
        return "MISSING"
    return "AUTO" if field.confidence >= REVIEW_THRESHOLD else "HUMAN_REVIEW"
```

> **Aha!** A specialist service tells you **how sure it is** about each field. When an LLM reports its own confidence, that is only more generated text. When you need a reliable signal for "should a human check this?", specialists are better.

**A worked example:** with `REVIEW_THRESHOLD = 0.85`:

- Geeta's invoice id (0.97) goes to `AUTO`.
- The date (0.91) goes to `AUTO`.
- The stained total (0.62) goes to `HUMAN_REVIEW`.

Pankaj checks one field, not the whole document.

> **Boundary check:** a confidence score is the model's own estimate, not a guarantee. 0.85 means different things for different document types. Before you choose a threshold (limit), measure accuracy at several values on a labelled set of **your** documents.

**Edge cases and exceptions:**

- **Several invoices in one PDF.** `result.documents` can hold more than one. Decide which one the ticket is about, or send it to a person.
- **Locale** (country format). `1.299,00` and `1,299.00` are the same amount in different countries. Use the typed value that the service returns, not the raw text, and record the currency.

> **Mini-challenge:** after go-live, 40% of invoice totals go to `HUMAN_REVIEW`. Pankaj's team has far too much work. What do you check before you lower the threshold?

<details><summary>Answer</summary>

Find where the low scores come from. Group them by document source and page quality. Often one supplier's scanner or one phone-photo upload path explains most of them.

Fix the quality at upload, and think about a custom model for a common layout. Only then measure precision (how often accepted values are right) again at a lower threshold.

</details>

### Content Understanding: the newer, multimodal middle ground

**Azure Content Understanding** (part of Foundry Tools) is Microsoft's newer service. It turns **documents, images, audio and video** into structured output that you define. It combines specialist extraction with generative AI.

You describe the fields you want (a schema, called an "analyzer"). It returns them, often with grounding (a pointer to where each value came from).

It sits **between** two options:

- Document Intelligence: precise, fixed models.
- A plain multimodal LLM: flexible, but you build all the connections yourself.

Its status changes quickly. Some features are generally available, others are still in preview, and features differ by region. **Check the current Content Understanding page on Microsoft Learn** before you design around it.

| Need | Good first choice |
|---|---|
| Many standard invoices and receipts | Document Intelligence prebuilt models |
| Your own fixed form layout | Document Intelligence custom extraction |
| Mixed documents, images, audio and video into one schema | Content Understanding |
| One-off reasoning ("does this letter threaten legal action?") | A chat model over the extracted text |

> **Watch out!** **Poor scans hurt every option.** Crooked, low-resolution, shadowed or stained pages lower OCR accuracy. The errors then pass into later steps without any warning. Check page quality (resolution, angle) at upload. Ask for a new scan when it is bad. Track accuracy *per document source*, so you notice when one supplier's scanner gets worse.

## Part 6: Words across languages, Language and Translator

Two more specialists are worth knowing:

- **Azure AI Language:** sentiment (mood) analysis, key phrases, named entities (names of people, places and so on) and summarisation. It also does **PII detection and redaction** (finding and hiding personal data) and conversational language understanding. For AirPure, **PII detection** is the most useful. Mask names, emails, phone numbers and addresses in transcripts *before* you store them or send them anywhere.
- **Azure AI Translator:** translates text and documents in many languages. With a custom glossary (word list), "AirPure 300" is never translated into something silly.

> **Aha!** Modern chat models can also find sentiment and translate. So why use the specialists? **Volume, cost, consistency and compliance** (following rules). For a million reviews a month, a dedicated model is far cheaper and gives more consistent results than asking a large LLM a million times.

"Must we hide the names?" asks Pankaj. "I need to know who called."

"You see the name in the ticket," you say. "But the transcript travels. It goes to storage, to the summary model and later into the search."

"And Geeta's address travels with it."

"Not if we mask it first."

**A worked example:** before storage, the transcript line "This is Geeta, I'm at 14 Elm Road" becomes "This is [PERSON], I'm at [ADDRESS]". The order number stays, because it is not a standard PII type. If your rules treat it as sensitive, add a regex layer (Mini-challenge 4).

> **Boundary check:** PII detection is also a model, so it misses things, especially unusual names and mixed-language text. Treat it as a strong first layer. Add patterns for formats that you know. Keep data only for a short time, as a safety net.

## Part 7: When prebuilt isn't enough, custom models

Sometimes no ready-made service does your job well enough. Then you can train a model on your own examples.

**In plain English:** a custom model is one that is trained on **your** examples. It can be a small classic model for one narrow label, or a fine-tuned language model for one narrow behaviour.

**The everyday analogy:** a temporary worker with a manual, or a trained specialist. RAG (search first, then answer) gives the temporary worker the current manual. Training makes a specialist who is fast at one job, but remembers the manual as it was on the training day.

Before you start training, try these steps **in order**. Stop at the first step that passes your evaluation (test). For example, if a better prompt already gives the right priority, nobody has to train anything:

```mermaid
flowchart TB
  A["1 · Better prompt plus structured output"] --> B["2 · Add examples in the prompt<br/>few-shot"]
  B --> C["3 · Add RAG<br/>if the model lacks knowledge that changes"]
  C --> D["4 · A small classic ML model<br/>if it is a narrow label at huge volume"]
  D --> E["5 · Fine-tune a model<br/>stable task, many examples, cost or speed still too high"]
```

"Let's train a model on our return policy," says a second developer. "Then it knows everything."

"And when the policy changes next month?" you ask.

"Then we train it again. And again... No. Let's search in the policy."

The first line of this table is exactly that case:

| The problem | The right fix | Why |
|---|---|---|
| The model doesn't know your return policy | **RAG** | Facts change; RAG reads the current version |
| The output format is inconsistent | **Prompt plus structured output** | Strict schemas fix the shape, training does not |
| You need "priority: low/medium/high" on 50,000 tickets a day | **Classic ML or a fine-tuned small model** | Cheap, fast and consistent for large numbers |
| A very specific writing style that the prompt cannot describe | **Fine-tuning** | A model can learn style and format |
| The model gives unsafe answers | **Guardrails** (safety checks, [Chapter 6](#azure-production)) | Never fix safety with training alone |

> **Watch out!** **Fine-tuning does not teach facts reliably.** Suppose you fine-tune on last month's policies. The model will then confidently repeat last month's policies for ever. Put facts in RAG. Use fine-tuning for behaviour and style.

### Option A: a classic ML model with Azure Machine Learning

Not everything needs an LLM. Suppose you want to predict **ticket priority** from a few features: product, issue type, repeat customer, and words like "fire" or "smoke". This is a classic classification (sorting into groups) problem. A small model trained on your old tickets can be **faster, cheaper and easier to explain** than any LLM.

**Azure Machine Learning** is the platform for this. It has workspaces, compute (machines), experiment tracking with MLflow, a **model registry** (a list of saved models), pipelines, and **managed online endpoints** that serve models over HTTPS.

**A worked example, with illustrative numbers:**

- The test set has 200 "high" tickets.
- The model finds 170 of them. That is 85% recall.
- So **30 urgent tickets** in the test set would wait in the normal queue.

Overall accuracy can still look like 96%, because most tickets are "normal". That is why the training code below says to look at recall for "high".

**Edge cases and exceptions:**

- **Wrong or mixed labels.** Two staff members label the same ticket differently. First measure how often people agree. A model cannot reach a target that the team cannot agree on.
- **New products.** A new product brings words that the classifier has never seen. Watch for drift (the data slowly changes) and retrain on new labels.

> **Mini-challenge:** the priority model scores 96% accuracy and 40% recall on "high". Kavya asks if it can go live. What do you say?

<details><summary>Answer</summary>

Not as the only check. It misses 6 in 10 urgent tickets. Accuracy looks good only because most tickets are normal. If you use it at all, add a rule: anything with a score near the limit (or with the words "smoke" or "fire") goes to the high queue. Then retrain it for better recall.

</details>

#### Train locally with scikit-learn

```python
# train_priority.py  (shape only)
import mlflow, mlflow.sklearn
import pandas as pd
from sklearn.pipeline import make_pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report

df = pd.read_csv("historical_tickets.csv")         # columns: text, priority (labelled by agents)
X_train, X_test, y_train, y_test = train_test_split(df.text, df.priority, test_size=0.2,
                                                    stratify=df.priority, random_state=42)

model = make_pipeline(TfidfVectorizer(ngram_range=(1, 2), min_df=3),
                      LogisticRegression(max_iter=1000, class_weight="balanced"))

with mlflow.start_run():
    model.fit(X_train, y_train)
    print(classification_report(y_test, model.predict(X_test)))   # look at recall for "high"!
    mlflow.sklearn.log_model(model, artifact_path="model", registered_model_name="ticket-priority")
```

#### Deploy it to a managed online endpoint

```python
# deploy_priority.py  (shape only: azure-ai-ml SDK v2)
from azure.ai.ml import MLClient
from azure.ai.ml.entities import ManagedOnlineEndpoint, ManagedOnlineDeployment
from azure.identity import DefaultAzureCredential

ml = MLClient(DefaultAzureCredential(), "<subscription-id>", "<resource-group>", "<workspace>")

endpoint = ManagedOnlineEndpoint(name="ticket-priority", auth_mode="aad_token")
ml.online_endpoints.begin_create_or_update(endpoint).result()

model = ml.models.get(name="ticket-priority", label="latest")
deployment = ManagedOnlineDeployment(
    name="blue",
    endpoint_name="ticket-priority",
    model=model,                      # an MLflow model needs no scoring script
    instance_type="<a small CPU SKU>",
    instance_count=1,
)
ml.online_deployments.begin_create_or_update(deployment).result()

endpoint.traffic = {"blue": 100}
ml.online_endpoints.begin_create_or_update(endpoint).result()
```

> **Aha!** Notice that the deployment is called **"blue"**. Managed endpoints support **blue-green deployments**. You deploy a new "green" model next to the old one, send it 10% of the traffic, compare, then switch. This lets you update models without one big, risky release.

#### MLOps in one breath

MLOps means the practices for running machine learning models in production.

- **Track** every experiment (data version, code version, metrics) with MLflow in the workspace.
- **Register** models with versions and tags. Never deploy a file from someone's laptop.
- **Automate** training and evaluation in Azure ML pipelines, started from GitHub Actions or Azure DevOps.
- **Monitor** data drift and accuracy in production. Retrain when things change (new products change the words in tickets).
- For LLM-based flows, Azure ML and Foundry also offer **prompt flow** to build, evaluate and deploy chains of prompts. Many teams now do this in code with Agent Framework plus Foundry evaluations, but you will see prompt flow in existing projects.

### Option B: fine-tuning a model in Microsoft Foundry

Microsoft Foundry supports **fine-tuning** for some models. You upload examples (input and ideal output), train, and deploy your own version. Several methods exist: supervised fine-tuning, preference tuning, reinforcement fine-tuning and distillation. Which models and methods you can use depends on the model and region, so check the current Foundry fine-tuning docs.

When is fine-tuning worth it? When **all** of these are true:

| Condition | AirPure check |
|---|---|
| The task is **narrow and stable** | Sorting ticket intent into 12 fixed categories: yes |
| You have **hundreds to thousands of good examples** | Two years of tickets labelled by staff: yes |
| A prompt with a strong model already **works**, but is too slow or costly for your volume | 50,000 tickets a day on a large model: yes |
| You can **measure** the result on a test set that was not used for training | Yes, with the eval (test) set from [Chapter 6](#azure-production) |

"And if one 'yes' is missing?" asks Kavya.

"Then we wait," you say. "For example, without the test set, we pay for the training and never find out if it helped."

One strong pattern here is **distillation**. A big model labels thousands of examples, and humans check them. Then you fine-tune a **small** model to copy those results. You get most of the quality for much less cost and waiting time.

> **Boundary check:** a fine-tuned model depends on its base model. When the base version is retired (removed), you must retrain on a newer base and test again. Check the current docs for each model's lifecycle. Keep the training data and eval set. Then retraining is one pipeline run, not a new project.

> **Watch out!** Fine-tuned deployments can have **hosting costs** even when nobody uses them. This depends on the deployment type. Read the pricing page for your model and deployment type before you leave one running. Compare the total with just using a prompt on a small base model.

## The multimodal architecture at a glance

This is how photos, calls and scanned invoices move through AirPure's copilot. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  IN["Customer ticket<br/>text, photo, call or scanned invoice"] --> FN["Intake<br/>Azure Functions"]
  FN --> BL["Blob Storage<br/>photos, audio, scans"]
  FN --> V["Azure AI Vision<br/>OCR on serial labels"]
  FN --> MM["Foundry Models<br/>multimodal model reads the photo"]
  FN --> SP["Azure AI Speech<br/>call transcription"]
  FN --> DI["Document Intelligence<br/>prebuilt invoice model"]
  FN --> LG["AI Language<br/>mask personal data"]
  MM --> CS["Content Safety"]
  DI --> Q["Service Bus<br/>route by confidence score"]
  Q --> ML["Azure Machine Learning<br/>priority classifier endpoint"]
```

## Part 8: The master decision table, which service for which job

"Which service is the best?" asks Pankaj.

"What do you want to do with it?" you ask back.

"Read a serial number from a sticker."

"Then it's the second line. And read the last column too. It says what people try first, and why they come back."

So find your job on the left, then read across:

| Job | First choice | Second choice | Avoid |
|---|---|---|---|
| Describe or judge a photo | Multimodal chat model | AI Vision caption and tags | Training a custom model first |
| Read exact text from an image | AI Vision Read (OCR) | Document Intelligence Read | Asking an LLM to "transcribe" serial numbers |
| Many standard invoices and receipts | Document Intelligence prebuilt | Content Understanding | A plain LLM over the PDF |
| Your own fixed form | Document Intelligence custom extraction | Content Understanding | Only a prompt, for large volumes |
| Mixed media into one schema | Content Understanding | Specialists plus an LLM | Building it all by hand |
| Transcribe calls | Speech batch transcription | Fast transcription | A chat model for large volumes of raw audio |
| Live voice assistant | Speech plus real-time voice APIs in Foundry | Speech-to-text, then chat, then text-to-speech | Long batch pipelines |
| Mask private data | AI Language PII detection | Regex for known formats, as a second layer | Hoping the LLM ignores it |
| Translate with brand terms | Translator with a custom glossary | Chat model | Legal text translated by machine and not checked |
| One narrow label for very many items | Classic ML in Azure ML, or a fine-tuned small model | Small chat model | A large model on every item |
| Answers from knowledge that changes | RAG ([Chapter 3](#azure-rag-search)) | | Fine-tuning facts into the model |

## Part 9: Cost and latency, the physics of multimodal

Pictures, pages and audio are each billed and timed in their own way. Latency means the time you wait for an answer.

| Input type | What drives the cost | Latency | Tip |
|---|---|---|---|
| Images to an LLM | Image tokens (grow with resolution) | Seconds | Resize; low-detail where possible; cache by image hash |
| OCR and Document Intelligence | Per page | About a second to tens of seconds per document | Run in a batch overnight when nobody is waiting |
| Speech to text | Per audio hour | Real time, or batch | Batch for recordings; real time only when someone is listening |
| Text to speech | Per character | Starts quickly when streamed (sent piece by piece) | Cache common phrases ("Thanks for calling AirPure") |
| Custom ML endpoint | Compute hours (always on) | Milliseconds | Choose the right machine size; autoscale |
| Fine-tuned model | Training plus hosting plus tokens | Like the base model | Compare the total cost with a small base model |

Never guess prices. They change, and they differ by region and deployment type. Use the **Azure pricing calculator** and each service's pricing page. Record the **cost per ticket** in your own telemetry (monitoring data) ([Chapter 6](#azure-production)).

"So we take the cheapest service," says Kavya.

"Cheapest per page, or per ticket?" you ask. "If it reads badly, Pankaj checks every total by hand."

Pankaj looks up from his screen. "Per ticket, please."

> **Boundary check:** the cheapest service per item is not always the cheapest per ticket. One extra human review at Pankaj's hourly cost costs more than thousands of OCR pages. So compare the **cost per correctly handled ticket**, including review time.

> **Real-world scenario:** A team sends every invoice PDF, all 20 pages, directly to a large multimodal model. The bill shocks everyone. They switch to Document Intelligence for extraction (paid per page, cheap). They send only the extracted fields to a small model for the "does this look odd?" check. The cost falls a lot, and accuracy goes *up*, because the specialist reads numbers more reliably.

The same invoice job, before and after the change:

```mermaid
flowchart TB
  subgraph before["Before · one giant call"]
    pdf1["Invoice PDF, all 20 pages"] --> big["Large multimodal model"]
  end
  subgraph after["After · the specialist extracts, the generalist reasons"]
    pdf2["Invoice PDF"] --> di["Document Intelligence<br/>prebuilt invoice, priced per page"]
    di --> fld["Extracted fields<br/>with confidence scores"]
    fld --> sm["Small model<br/>does this look odd?"]
  end
```

## Part 10: Pitfalls hall of fame

Several of these mistakes put people's private data at risk. For example, a customer takes a photo of the damaged box, and the home address is on the label.

> [!CAUTION]
> Photos and calls can contain faces, addresses and other private details. Keep only what you need, and tell callers about recording.

| Pitfall | What happens | Do instead |
|---|---|---|
| **Private data in images** | Photos show faces, home addresses on parcels, other people | Find and blur faces and labels before storage; keep only what you need; keep it for a short time |
| **Audio without consent** | Legal risk, loss of trust | Tell callers about recording; follow your rules on keeping data; mask PII in transcripts |
| **Poor scans** | OCR errors damage data without any warning | Check quality at upload; ask for new scans; track accuracy per source |
| **LLM "reads" exact codes** | Serial numbers that look right but are wrong | OCR, then a regex, then an exact lookup |
| **Trusting LLM confidence** | "I'm 95% sure" means nothing | Use specialist confidence scores, or calculate confidence in code |
| **Fine-tuning to add facts** | Old answers, said with confidence | RAG for facts; fine-tune for behaviour |
| **One giant multimodal call** | Slow, costly, hard to debug | Specialists extract; the LLM reasons about the extracted data |
| **Custom model with no monitoring** | Accuracy gets worse as products and language change | Watch for drift and re-test on a schedule |

## Mini-challenges

> **Mini-challenge 1 · The no-words ticket:** Build a small script. It takes a photo, a voice note and a scanned invoice for the same complaint. It makes **one** support form (summary, product, order number, issue type, priority, mood). Which fields came from which input? Store that next to each field as `source: "photo" | "audio" | "invoice"`.

> **Mini-challenge 2 · Specialist versus generalist:** Take ten photos of product labels. Read the serial numbers with AI Vision OCR, and also with a multimodal LLM. Count the exact matches. Which one won, and by how much?

> **Mini-challenge 3 · Right-size it:** You get 50,000 tickets a day and need a priority label. Sketch two designs. (a) A large chat model on every ticket. (b) A classic ML model in Azure ML, with a chat model only for cases where it is not sure. Which numbers would you collect to choose between them?

> **Mini-challenge 4 · Privacy first:** Run a call transcript through AI Language PII detection. What did it find? What did it miss? If your rules say AirPure order numbers are sensitive, add a regex layer for them.

### Check yourself

1. When should you use OCR instead of a multimodal LLM?

<details><summary>Answer</summary>

Whenever you need exact characters: serial numbers, codes, amounts. Then check the result with a regex and an exact lookup.

</details>

2. Why are Document Intelligence confidence scores more useful than an LLM saying "I'm sure"?

<details><summary>Answer</summary>

The service calculates a number for each field, and you can calibrate it (compare it with real results) on a labelled test set. An LLM's "I'm sure" is only more generated text.

</details>

3. Name two things fine-tuning is **not** for.

<details><summary>Answer</summary>

Any two of these: adding facts that change (use RAG), fixing the output shape (use structured output), and fixing safety (use guardrails).

</details>

4. What does a "blue-green" deployment on a managed online endpoint let you do?

<details><summary>Answer</summary>

Run a new model version next to the old one, send it a part of the traffic, compare, then switch. You do not need one big release.

</details>

5. What's the first thing to do when OCR accuracy suddenly drops for one customer?

<details><summary>Answer</summary>

Check the input: page quality and document source. A new scanner or upload path is a more likely cause than the OCR model.

</details>

6. A customer sends a perfect photo of an undamaged AirPure 300 with a complaint about a rattle. The model says `damage_type: "none"`. Reject the claim?

<details><summary>Answer</summary>

No. You cannot see a rattle, so the photo cannot prove the customer wrong. Send it to a person, or ask for a short video or audio clip.

</details>

Next: [Chapter 6 · Production-ready and bulletproof](#azure-production), where we protect all of this with Content Safety, security, evaluation and cost control.

## Summary

- Use a general model for judgement and a specialist for exact, high-volume jobs.
- Use OCR when you need exact characters, such as serial numbers.
- Speech, Document Intelligence and Content Understanding turn calls and files into data.
- Build a custom model only when ready-made options are not enough.
- Protect the private data in photos, audio and scans.

## Next steps

- [Chapter 6 · Production-ready and bulletproof](#azure-production)
- [AI project types and reference architectures](#azure-project-types)
- [Final boss challenge and next steps](#azure-capstone)

## Sources

- Microsoft Learn, *What is Azure AI Vision? / Image Analysis*: https://learn.microsoft.com/azure/ai-services/computer-vision/
- Microsoft Learn, *Azure AI Speech documentation* (speech to text, batch transcription, text to speech, voice gallery): https://learn.microsoft.com/azure/ai-services/speech-service/
- Microsoft Learn, *Azure AI Document Intelligence documentation*: https://learn.microsoft.com/azure/ai-services/document-intelligence/
- Microsoft Learn, *Azure Content Understanding* (Foundry Tools): https://learn.microsoft.com/azure/ai-services/content-understanding/
- Microsoft Learn, *Azure AI Language: PII detection*: https://learn.microsoft.com/azure/ai-services/language-service/personally-identifiable-information/overview
- Microsoft Learn, *Azure AI Translator*: https://learn.microsoft.com/azure/ai-services/translator/
- Microsoft Learn, *Azure Machine Learning: managed online endpoints, MLflow models and the SDK v2*: https://learn.microsoft.com/azure/machine-learning/
- Microsoft Learn, *Fine-tuning in Microsoft Foundry*: https://learn.microsoft.com/azure/foundry/
- Microsoft Learn, *Use vision-enabled chat models* (images as input): https://learn.microsoft.com/azure/foundry/openai/
- Microsoft, *Responsible AI transparency notes for Speech and custom neural voice* (consent requirements)
- Microsoft Learn, *Use the GPT Realtime API for speech and audio* and *via WebRTC*: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/realtime-audio
