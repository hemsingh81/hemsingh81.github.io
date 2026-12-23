LabFilm.kit("azure-api-calls", `
# azure-api-calls | ✉️ | The letter / without an end
@title ✉️ ✂️
- A letter arrives, and it stops in the middle of a sentence. What happened? {shake 1}
@stall
r: A draft for Geeta said: we'll send a replacement as soon as. {sign … as soon as}
r: Nothing came after that. But every call showed 200, and that means success. {sign ✅ 200 = success}
j: Then the network lost the rest. Let's send it again!
p: When my brother's letter stops, I look at the back. Maybe his paper was full. {table ✉️📄}
@map a 📱 Your app > b 🤖 Model > c 💬 Answer ; b > +d 🏷️ Note
- Your app sends one request to the model. {a>b question}
- The answer comes back, and everybody reads it. {b>c text} {hot c}
- But a small note comes with it. Nobody looked there. {cool c} {show d}
- The note is called finish reason. It says why the model stopped. {hot d} {sign finish_reason}
@place 1 | ✅ stop | +📄 length | +🔧 tool_calls
- Stop means: I finished. {ok 1}
- Length means: my paper is full. The answer is cut off. {show 2} {no 2}
- Tool calls means: please look something up for me. {show 3}
- So first the note, then the answer. {rule Read why it stopped, | then trust the answer.}
@decide The note says: length | 📄
- Now you. The answer is cut off, and the note says length. What do you do?
A Send the same thing again = The paper is still too small, so it stops again. C is better: give it more room.
B Show the half answer = Geeta would read half a promise. C is better: give it more room.
C* Raise the limit, ask again = Good choice! The model gets more room, and you check the note again.
@compare 🔁 Try again | ✋ Don't repeat
- Some errors go away. Wait a little, and try again. {left Short errors} {left Wait between tries}
- But a wrong request stays wrong. {right A wrong request}
- And be careful with actions. Nobody wants to pay twice. {right Paying twice}
@lesson ✉️ | Success doesn't mean complete. | The note says why it stopped. | Always look at the back
r: A successful call can still bring half an answer.
j: So my code reads first why the model stopped.
p: And I always look at the back of the letter! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
