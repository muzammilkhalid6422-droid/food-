const answers = {
  tracking: {
    match: /\b(?:track(?:ing)?|(?:order|delivery) status|where(?:'s| is) my (?:food|order)|order.*(?:kab|kahan|kidhar|poh[au]nch|nahi a[ay]+a|late)|delivery.*(?:kab|kahan|kidhar|late))\b/i,
    en: "Open My Orders, find your order, and choose Track Live Status to see its progress. If you need to ask the restaurant about a delay, use Messages.",
    ur: "My Orders kholein, apna order dhoondein aur Track Live Status dabayein. Agar order late hai to Messages mein restaurant se pooch sakte hain.",
    link: ["/orders", "My Orders"],
  },
  checkout: {
    match: /\b(?:check\s*out|(?:place|submit|confirm) (?:an |my |the )?order|order.*(?:kaise|kes[ae]y?|kese|karna|karun|karein|krna)|(?:kaise|kes[ae]y?|kese).*order)\b/i,
    en: "Add food from the menu, open your cart, and continue to checkout. Choose or add a delivery address, select a payment method, and place your order.",
    ur: "Menu se khana cart mein add karein. Cart se checkout kholein, delivery address aur payment method select karein, phir order place karein.",
    link: ["/cart", "Open cart"],
  },
  payments: {
    match: /\b(?:pay(?:s|ing|ment|ments)?|charges?|deduct(?:ed)?|refunds?|stripe|cash|cod|card|proof|receipt|otp|bank transfer|paise|paisay|raqam)\b/i,
    en: "At checkout, choose Cash on Delivery or pay by card through Stripe when available. Cash on Delivery is paid when the food arrives. Checkout handles payment confirmation automatically. For a problem with an existing order, open My Orders.",
    ur: "Checkout par Cash on Delivery ya, available ho to, Stripe se card payment select karein. Cash khana milne par dein. Checkout payment khud confirm karta hai. Maujooda order mein payment ka masla ho to My Orders kholein.",
    link: ["/orders", "My Orders"],
  },
  seller: {
    match: /\b(?:messages?|contact|cancel(?:lation)?|wrong order|missing items?|arrived without|seller se|restaurant se|rabta)\b/i,
    en: "Open the restaurant’s shop and start a conversation there. For an existing conversation, open Messages. Ask the restaurant about order changes or missing items.",
    ur: "Restaurant ki shop se conversation shuru karein. Purani baat cheet ke liye Messages kholein. Order change ya missing item ke baare mein restaurant se poochein.",
    link: ["/restaurants", "Browse restaurants"],
  },
  menu: {
    match: /\b(?:menu|restaurants?|dishes|food recommendations?|budget|khana)\b/i,
    en: "Browse the menu to see food and prices. For suggestions by dish or budget, sign in and open the food assistant.",
    ur: "Khana aur prices dekhne ke liye Menu kholein. Dish ya budget ke mutabiq suggestions ke liye sign in karke Food Assistant kholein.",
    link: ["/menu", "Browse menu"],
  },
};

export const helpDeskPrompts = [
  "How do I track my order?",
  "How do I check out?",
  "What payment methods can I use?",
];

const romanUrdu = /\b(?:mera|meri|mujhe|aap|apna|kya|kaise|kes[ae]y?|kahan|kidhar|kab|karna|karun|karein|krna|batao|bataein|mein|hai|hain|paise|paisay)\b/i;

const matchOrder = ["tracking", "payments", "seller", "checkout", "menu"];

export function helpDeskAnswer(question, intent) {
  const urdu = romanUrdu.test(question);
  const answer = intent
    ? Object.hasOwn(answers, intent) && answers[intent]
    : answers[matchOrder.find(topic => answers[topic].match.test(question))];

  if (answer) return { content: answer[urdu ? "ur" : "en"], link: answer.link };
  if (!intent) return null;

  return {
    content: urdu
      ? "Main order tracking, checkout, payment aur restaurant se rabte mein madad kar sakta hoon. Neeche se sawal select karein ya apna sawal dobara likhein."
      : "I can help with order tracking, checkout, payments, and reaching a restaurant. Try a suggested question or rephrase yours.",
  };
}
