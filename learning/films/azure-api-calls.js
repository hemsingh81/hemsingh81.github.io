LabFilm.kit("azure-api-calls", `
# azure-api-calls | ✉️ | The letter / without an end
@title ✉️ ✂️
- A letter arrives, and it stops in the middle of a. Yes, that's the end. {shake 1}
@scene desk | Pankaj, support agent ; Kavya, support lead
- Tuesday, 11:20. Pankaj reads the third strange draft today. {table 📄📄📄}
Pankaj: Sorry about the rattle, Geeta. We'll send a replacement as soon as. {sign … as soon as}
Kavya: As soon as what?
Pankaj: That's all. There isn't any more. {shake pankaj}
Kavya: But every call says 200. That means success! {sign ✅ 200 = success}
- Success. And half a promise lies on the desk. {dark}
@map a 📱 Our code > b 🤖 Model > c 💬 Answer ; b > +d 🏷️ Note
- Our code asks, and the model answers. {a>b question} {b>c text}
- But a small note came with every answer. Nobody opened it. {show d} {hot d}
@stall
j: What can a note tell us? The letter is broken!
p: When my brother's letter stops, I look at the back. There it says: paper full! {table ✉️📄}
@place 1 | ✅ stop | +📄 length | +🔧 tool_calls
- The note is called finish reason. Stop means: I finished. {ok 1}
- Length means: my paper is full. There it is! {show 2} {no 2}
- Tool calls means: please look something up for me. {show 3}
@decide The note says: length | 📄
- Now you. The answer is cut off, and the note says length. What do you do?
A Send the same thing again = The paper is still too small, so it stops again. B is better: give it more room.
B* More room, then ask again = Good choice! The model can finish, and you read the note again.
C Let Pankaj write the end = He can, but the next draft stops, too. B is better: give it more room.
@scene desk | Arjun, builds the copilot ; Pankaj, support agent
Arjun: Now my code reads the note first. You only get whole letters. {table 🏷️}
Pankaj: We'll send a replacement as soon as you confirm your address. {sign A whole sentence!}
- What a beautiful end. {rule First read the note, | then trust the answer.}
@lesson ✉️ | Success doesn't mean complete. | The note says why it stopped. | Always look at the back
r: A successful call can still bring half an answer.
j: So my code asks first why the model stopped.
p: And I always turn the letter round! {hop thing}
- On the page, you open the whole note. It also knows what the answer cost.
`);
