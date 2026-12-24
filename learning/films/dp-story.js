LabFilm.kit("dp-story", `
# dp-story | 🍳 | No spoon? / Buy a new kitchen!
@title 🍳 🥄 ❓
- The spoon is gone. Do you buy a new kitchen today? {hop 1}
@scene office | Divya, head of product ; Amit, lead developer ; Vikram, CTO
Divya: Buy more, pay less. It's one rule! {sign Buy more, pay less}
Divya: This is week three. Why isn't it live?
Amit: Because it lives in four places. {look amit}
Vikram: And now somebody says "rewrite". I've seen one. {sign A rewrite?}
Vikram: Eighteen months. And nothing came out. {dark}
@place 🗄️ Database | 🧩 Code | 🛒 Cart | 🌙 Night job
- The same rule, four times. Now change the first one. {hot 1} {bubble 1 New price!}
- The cart still says the old price. And so does the invoice at night. {bubble 3 Old price!} {shake 4}
@stall
p: When I can't find my spoon, I tidy one shelf. {table 🥄🍳}
j: One shelf? And the rest stays a mess?
p: Until tomorrow. Today, people want tea.
@decide Week three, and the rule isn't live | 🥄
- Now you. The old code is a mess. What do you do?
A Write it all new = Vikram has seen that: eighteen months, and nothing came out. C is better: move one rule.
B Copy the rule once more = Then it lives in five places. C is better: move one rule.
C* Move this one rule out = Good choice! It gets one clean place, and the shop stays open.
@time Month 0 🏠 One app | +Month 2 🗂️ Tidy inside | +Year 1 📦 Some move out | +Year 4 🌍 Full copies
- That's how the system grows. First, they tidy the one app. {show 2} {hot 2}
- Later, a few parts move out, and only the ones that hurt. {show 3}
- In year four, there are full copies in three regions. {show 4} {rule First the trouble. | Then the pattern.}
@scene desk | Mary, buying manager ; Divya, head of product
Mary: 2,000 tins, and there's my better price! {sign 🪣 2,000 tins, tier 3}
Divya: The rule has one place now. The next one takes days, not weeks. {hop divya}
@lesson 🍳 | First the trouble, then the pattern. | One part at a time. | Look for the spoon first
r: First the trouble, then the pattern.
j: And change one part at a time.
p: The spoon was in the tea. It's always in the tea! {hop thing}
- Thirteen troubles wait on the page. Which one do you know from your work?
`);
