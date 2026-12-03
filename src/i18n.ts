import { usePrefs } from './data/store.ts'

/**
 * English is the source language and the key. Polish covers the interface chrome; lessons and generated coach
 * explanations are English-only for now (tracked in the requirement checklist), and fall back gracefully.
 */
const pl: Record<string, string> = {
  Home: 'Start', Play: 'Graj', Train: 'Trening', Learn: 'Nauka', Review: 'Analiza gier', Analyze: 'Analiza', Progress: 'Postępy', Library: 'Biblioteka', Settings: 'Ustawienia', 'Send feedback': 'Wyślij opinię', Search: 'Szukaj', Customize: 'Wygląd',
  Continue: 'Dalej', Back: 'Wstecz', Skip: 'Pomiń', 'Finish later': 'Dokończ później', Close: 'Zamknij', Start: 'Zacznij', 'Start session': 'Rozpocznij sesję',
  'Daily training': 'Codzienny trening', 'Picked for you': 'Wybrane dla ciebie', 'Your path': 'Twoja ścieżka', 'Why this?': 'Dlaczego to?',
  'Give me a hint': 'Daj wskazówkę', 'Show me more': 'Pokaż więcej', 'Show the solution': 'Pokaż rozwiązanie', 'Next puzzle': 'Następne zadanie',
  'Playing Elo': 'Elo w grze', 'Puzzle rating': 'Ranking zadań', 'Not assessed yet': 'Jeszcze nie oceniono', Fundamentals: 'Podstawy', Tactics: 'Taktyka',
  Checkmates: 'Maty', Endgames: 'Końcówki', Strategy: 'Strategia', 'Quick customize': 'Szybka personalizacja', Language: 'Język',
}

export function translate(language: 'en' | 'pl', text: string) {
  return language === 'pl' ? pl[text] ?? text : text
}
export function useT() {
  const { language } = usePrefs()
  return (text: string) => translate(language, text)
}
