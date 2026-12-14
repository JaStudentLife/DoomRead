import type { ReadingDocument } from '../types';
import { parseTextOrMarkdown } from './parsers';

function buildStarter(params: {
  id: string;
  title: string;
  author: string;
  accent: string;
  markdown: string;
}): ReadingDocument {
  const parsed = parseTextOrMarkdown({
    rawText: params.markdown,
    fallbackTitle: params.title,
    author: params.author,
    format: 'starter',
  });
  return {
    ...parsed,
    id: params.id,
    title: params.title,
    author: params.author,
    coverAccent: params.accent,
    anchorBlockId: `${params.id}_c0_b0`,
    chapters: parsed.chapters.map((ch) => ({
      ...ch,
      blocks: ch.blocks.map((b, idx) => ({
        ...b,
        id: `${params.id}_c${ch.index}_b${idx}`,
      })),
    })),
  };
}

export function getStarterLibrary(): ReadingDocument[] {
  return [
    buildStarter({
      id: 'starter_47sec_mind',
      title: 'Reclaiming the 47-Second Mind',
      author: 'DoomRead Cognitive Lab · Field Guide',
      accent: '#0066CC',
      markdown: `# Why Micro-Waits Trigger Doomscrolling

Every modern workday is perforated by micro-waits: forty seconds while code compiles, two minutes while an agent runs tests, ninety seconds before a meeting starts. None of these gaps feel long enough to open a dense 400-word book page—yet they feel just uncomfortable enough to trigger an automatic reach for an infinite feed.

Across twenty years of empirical workplace studies at UC Irvine, psychologist Gloria Mark tracked how long people stay on a single screen before switching. In 2004, our average screen persistence was two and a half minutes. Today, it has collapsed to roughly forty-seven seconds.

> An infinite feed does not win because its content is better than a great book. It wins because its initiation cost is zero.

In Edmund Sonuga-Barke's Dual-Pathway Model of ADHD, task initiation breaks down when high upfront working-memory effort collides with delayed reward. A traditional e-reader greets a tired brain with a crowded wall of twenty lines and forces you to reconstruct where you left off hours ago. Social feeds strip away that friction entirely—handing you one bite-sized stimulus per swipe on a variable-ratio dopamine schedule.

## The Hidden Cost of a Two-Minute Scroll

Most people assume checking a short-form video or social feed during a two-minute wait only costs two minutes. Controlled research presented at ACM CHI by Francesco Chiossi and colleagues proved something far more alarming: short-form feeds actively degrade prospective memory.

Prospective memory is your prefrontal cortex's ability to hold onto an intended next step across an interruption—such as what variable you were about to inspect once your build finished. Because short-form feeds force a jarring semantic context switch every fifteen seconds, they overwrite that fragile goal buffer.

When you substitute a single continuous book or essay during that exact same two-minute wait, your brain stays anchored inside one coherent thread. You satisfy the kinetic urge to advance without shattering your prospective memory.

## Why Narrow Sidecars Beat Wide Pages

Look at the narrow column of this window. In landmark eye-tracking experiments at the Harvard-Smithsonian Center for Astrophysics, Matthew Schneps and colleagues discovered that narrow, short-line columns boosted reading speed in neurodivergent readers by twenty-seven percent and cut backward eye-skipping in half.

Wide pages trigger perceptual lateral crowding: peripheral letters to the left and right compete for spatial attention, causing the eye to lose its line and jump backward. Combined with Marco Zorzi's PNAS findings on slightly airier letter spacing, a docked sidecar window turns geometry into an attentional prosthetic.

> Notice what you will not find here: artificial half-word bolding. Peer-reviewed trials by Joshua Snell in Acta Psychologica (2024) demonstrated that bolding the start of every word yields zero gain in speed or comprehension. Real typography respects whole word shapes.

## Climbing the Attention Ladder

Cold-turkey willpower fails because boredom cues remain unaddressed. DoomRead uses habit substitution paired with progressive scaffolding—what we call the Attention Ladder.

On Rung 1 (Pulse), each card holds just one or two crisp sentences—roughly thirty-eight words. Advancing with Space, the Down arrow, or a gentle scroll wheel flick feels every bit as effortless as flicking a feed. Above each card sits a quiet ghost line from the card before, eliminating Altmann and Trafton's resumption lag when you glance back from your work.

Turn on Auto-Wean in the toolbar, or step up whenever you feel your focus lock in: Pulse flows into Stride, Stride expands into Flow, and Flow graduates into a full Apple-grade Page. And whenever you are waiting on something brief, tap a 47s or 2m Wait Timer at the top—so a calm stopping cue brings you right back when your wait is done.`,
    }),

    buildStarter({
      id: 'starter_seneca_shortness',
      title: 'On the Shortness of Life',
      author: 'Lucius Annaeus Seneca',
      accent: '#2E5E4E',
      markdown: `# Time Leaked in Micro-Moments

It is not that we have a short time to live, Paulinus, but that we waste a great deal of it. Life is long enough, and a sufficiently generous amount has been given to us for the highest achievements if it were all well invested.

But when it is wasted in heedless luxury and spent on no good activity, we are forced at last by death's final constraint to realize that it has passed away before we knew it was passing.

> So it is: we are not given a short life, we make it short, and we are not ill-supplied but wasteful of it. Just as when ample and princely wealth falls to a bad owner it is squandered in a moment, while wealth however modest, if entrusted to a good custodian, increases with use, so our lifetime extends amply if you manage it properly.

Why do we complain about nature? She has acted kindly: life is long if you know how to use it. One person is gripped by insatiable greed, another by a laborious dedication to useless tasks; another is soaked in wine, another grows sluggish with torpor; another is exhausted by an ambition that always depends on the judgments of others.

Consider those whose restlessness keeps them tossing from one novelty to the next without fixed purpose. Even their leisure is anxious. They do not choose where their attention goes; they merely react to whatever tug is loudest in the room.

## Guarding Attention Like Property

Notice how fiercely people guard their physical property, yet how carelessly they hand out their hours. No one is found who is willing to distribute their money, yet to how many people does each of us distribute our life!

We are tight-fisted with property and money, yet think too little of wasting time, the one thing about which we should all be the toughest misers. If someone encroached upon your land by six inches, you would summon lawyers and draw boundary stones. Yet you allow idle distractions to annex entire afternoons of your mind without protest.

> Putting things off is the biggest waste of life: it snatches away each day as it comes, and denies us the present by promising the future. The greatest obstacle to living is expectancy, which hangs upon tomorrow and loses today.

## Conversation With the Wisest Minds

Of all people, only those are at leisure who make time for philosophy and deep reading; only they truly live. Not satisfied to guard their own lifetime alone, they annex every age to their own. All the harvest of the years that have gone before them is added to their store.

Unless we are the most ungrateful of creatures, those noble founders of sacred thoughts were born for us and prepared a way of life for us. By the labor of others we are led into the presence of things most beautiful, which have been brought out of darkness into light.

No era is closed to us; we have admission to every century. Whenever you step out of noise into a page written with care, Zeno, Pythagoras, Democritus, Aristotle, and Epicurus keep open house for you. None of them will force you to leave empty-handed; every one of them will send you back to your work calmer and sharper than you arrived.`,
    }),

    buildStarter({
      id: 'starter_william_james',
      title: 'Attention & The Plasticity of Habit',
      author: 'William James · Principles of Psychology',
      accent: '#6E479B',
      markdown: `# What Attention Really Is

Everyone knows what attention is. It is the taking possession by the mind, in clear and vivid form, of one out of what seem several simultaneously possible objects or trains of thought. Focalization, concentration, of consciousness are of its essence.

It implies withdrawal from some things in order to deal effectively with others, and is a condition which has a real opposite in the confused, dazed, scatterbrained state which in French is called distraction.

> My experience is what I agree to attend to. Only those items which I notice shape my mind—without selective interest, experience is an utter chaos.

There is no such thing as voluntary attention sustained for more than a few seconds at a time. What is called sustained voluntary attention is a repetition of successive efforts which bring back the topic to the mind. No one can possibly attend continuously to an object that does not change.

Keep your eye fixed on a single dot on the wall or repeat a single unvarying word, and within moments your mind slips sideways. To hold attention effortlessly, the object must unfold: it must reveal new aspects, turn corners, and reward curiosity along a single connected thread. That is the secret power of well-written prose.

## Bringing Back a Wandering Mind

The faculty of voluntarily bringing back a wandering attention, over and over again, is the very root of judgment, character, and will. An education which should improve this faculty would be the education par excellence.

Do not despise the moment when you catch your mind drifting three sentences down a page. The victory does not consist in never drifting; human neurology is built to scan its horizon. The training lies entirely in the gentle, unhurried act of returning to the sentence without self-reproach.

## Rewiring the Nervous System Through Substitution

Living creatures are bundles of habits. Every smallest stroke of virtue or of vice leaves its never so little scar upon the plasticity of our nervous tissue. When a stream of water first crosses a meadow, it hesitates among pebbles; let it run down the same furrow a hundred times, and the channel deepens until water flows nowhere else.

> Never attempt to leave an old channel dry without carving an immediate adjacent channel to receive the stream.

When you wish to break an automatic reflex—such as reaching for trivial stimulation whenever a brief pause interrupts your labor—launch the substitute action promptly at the very instant the cue arises. Let no friction block the better path. Every single time you convert an idle impulse into one focused paragraph, you deepen the new neural groove.`,
    }),

    buildStarter({
      id: 'starter_woolf_reading',
      title: 'How Should One Read a Book?',
      author: 'Virginia Woolf · The Second Common Reader',
      accent: '#8C4A27',
      markdown: `# Banish Preconceptions at the Door

In the first place, I want to emphasize the note of interrogation at the end of my title. Even if I could answer the question for myself, the answer would apply only to me and not to you. The only advice, indeed, that one person can give another about reading is to take no advice, to follow your own instincts, to use your own reason, to come to your own conclusions.

To admit authorities, however heavily furred and gowned, into our libraries and let them tell us how to read, what to read, what value to place upon what we read, is to destroy the spirit of freedom which is the breath of those sanctuaries. Everywhere else we may be bound by laws and conventions—there we have none.

> Do not dictate to your author; try to become him. Be his fellow-worker and accomplice.

If you open a page and hang back, and reserve and criticize at first sight, you are preventing yourself from getting the fullest possible value from what you read. But if you open your mind as widely as possible, then signs and hints of almost imperceptible fineness, from the twist and turn of the first sentences, will bring you into the presence of a human being unlike any other.

## Steep Yourself in This, Look How That Happened

Steep yourself in this, acquaint yourself with this, and soon you will find that your author is giving you, or attempting to give you, something far more definite. The thirty-two chapters of a novel—if we consider how to read a novel first—are an attempt to make something as formed and controlled as a building: but words are more impalpable than bricks; reading is a longer and more complicated process than seeing.

Perhaps the quickest way to understand the elements of what a novelist is doing is not to read, but to write; to make your own experiment with the dangers and difficulties of words. Recall, then, some event that has left a distinct impression on you—how at the corner of the street, perhaps, you passed two people talking. A tree shook; an electric light danced; the tone of the talk was comic, but also tragic; a whole vision, an entire conception, seemed contained in that moment.

When you attempt to reconstruct it in words, it breaks into a thousand conflicting impressions. Then turn from your blurred notes to the opening pages of a master—to Defoe, Jane Austen, or Thomas Hardy—and instantly you appreciate the quiet miracle of order happening line by line before your eyes.`,
    }),
  ];
}
