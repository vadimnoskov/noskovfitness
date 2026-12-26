/**
 * The console's address for links in emails to coaches (decision 0067): COACH_APP_URL (https://coach.noskovfitness.com)
 * once that domain works, otherwise the app's own address, which opens the console too.
 */
export const consoleUrl = () => `${(process.env.COACH_APP_URL || process.env.PUBLIC_APP_URL || 'https://app.noskovfitness.com').replace(/\/+$/, '')}/coach`;
