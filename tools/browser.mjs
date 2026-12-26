import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
export async function launch(extra = []) {
  const executablePath = await chromium.executablePath();
  const drop = /single-process|disable-web-security|AudioService/;
  return pw.launch({ executablePath, headless: true, args: [...chromium.args.filter((a) => !drop.test(a)), '--autoplay-policy=no-user-gesture-required', ...extra] });
}
