// Copying and sharing, in a way that also works on phones.

/**
 * Puts text on the clipboard. The modern way needs a secure page (https); on an older browser, or when the
 * app is opened by plain http on the home network, the old way through a hidden text field is used.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // not allowed just now: try the old way
  }
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  // 16px keeps iPhones from zooming in on the field for the moment it is there
  field.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
  document.body.append(field);
  field.select();
  field.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  field.remove();
  return ok;
}

/**
 * True on a phone or tablet that has its own "share" sheet. Computers may have one too, but there a copied
 * link is handier, so the buttons that open the sheet are for touch screens.
 */
export const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;

/**
 * Opens the device's "share" sheet: Telegram, Viber, Instagram and whatever else the person has.
 * 'shared' — sent on; 'closed' — the person closed the sheet; 'none' — the device has no such sheet.
 */
export async function share(data: ShareData): Promise<'shared' | 'closed' | 'none'> {
  if (!canShare()) return 'none';
  if (data.files && !(navigator.canShare?.(data) ?? false)) return 'none';
  try {
    await navigator.share(data);
    return 'shared';
  } catch (e) {
    return (e as Error | null)?.name === 'AbortError' ? 'closed' : 'none';
  }
}
