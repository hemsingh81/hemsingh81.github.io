LabFilm.kit("st-cheatsheet", `
# st-cheatsheet | 🚦 | Ninety seconds / at a red light
@title 🚦 🚐 📓
- A red light is short. And Sonu has a question. {hop 2}
@scene station | Asha, computing student ; Sonu, drives the ice van
Sonu: Quick! What's a partition again? {sign 🔴 Red}
Asha: Wait. It's here somewhere. {table 📓📓} {look asha}
- She looks for the page. She finds it. She takes a breath. {sign 🟢 Green}
Sonu: Too late. I have to drive! {shake sonu}
@time 0 🔴 Question | +60 📓 Page | +90 🟢 Drive on
- The question comes at once. {hot 1}
- The page is there after a minute. {show 2}
- After ninety seconds, the light is green. The answer was right, and it was too late. {show 3} {hot 3}
@stall
p: People don't ask me for ginger tea. They say: I'm cold! {table 🥶☕}
r: So write down what people say, and not what the thing is called.
@compare 📖 From A to Z | 🗣️ What people say
- In a dictionary, you need the word. But that's the word you've forgotten! {left Event time} {left Watermark}
- So Asha writes the sentence on the left, and the help beside it. {right "It rings twice!"} {right "All is quiet."}
@decide "The same call came twice!" | 📞
- Now you. Which card helps?
A A quicker computer = Then the second call only comes sooner. B is better.
B* One number for each call = Good choice! The number stays the same on each try. So the second copy is noticed.
C Never try again = Then one day, nobody calls at all. B is better.
@scene station | Asha, computing student ; Sonu, drives the ice van
Sonu: Cart 27 is quiet. Is that good? {sign 🔴 Red}
Asha: Perhaps the box is cold. Perhaps the battery is empty. {table 🧊🔋}
Asha: So don't ask how many are there. Ask who's missing! {look asha}
Sonu: Finished. And it's still red! {hop sonu}
- {rule Look for the sentence, | not for the word.}
@lesson 🚦 | Write down what people say | One card, one answer | Ready before it's green
r: A good sheet answers while there's still time.
j: And if the light turns green too early?
p: Then drive! The next red light always comes. {hop thing}
- On the page, fourteen sentences are waiting for you.
`);
