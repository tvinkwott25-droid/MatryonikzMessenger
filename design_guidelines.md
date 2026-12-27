# Design Guidelines: Матреникз Messenger

## Design Approach

**Selected Approach:** Design System-Based with Telegram/WhatsApp Reference Patterns

**Rationale:** Messaging applications prioritize efficiency, learnability, and consistency over visual novelty. Users expect familiar patterns that enable fast communication without cognitive load. We'll adapt proven messaging UI patterns while maintaining modern aesthetics.

**Key Design Principles:**
- Clarity over decoration
- Instant visual hierarchy for quick scanning
- Consistent patterns across all interaction points
- Minimal distractions from core messaging flow

## Typography System

**Font Family:** Inter (primary), SF Pro Display (fallback) via Google Fonts CDN

**Type Scale:**
- Chat Names/Headers: 16px, semibold (font-semibold)
- Messages: 15px, regular (font-normal)
- Timestamps/Metadata: 13px, medium (font-medium)
- Input Placeholder: 15px, regular
- Search/Filter: 14px, medium
- Status Indicators: 12px, medium

**Line Height:** 1.4 for messages (optimal readability), 1.2 for headers

## Layout System

**Spacing Primitives:** Tailwind units of 2, 3, 4, 6, and 8
- Micro spacing (between icons/text): 2 (0.5rem)
- Component padding: 3-4 (0.75-1rem)
- Section separation: 6 (1.5rem)
- Major layout gaps: 8 (2rem)

**Grid Structure:**
- Three-column layout for desktop: Sidebar (280px) | Chat List (360px) | Message View (flex-1)
- Two-column for tablet: Chat List (320px) | Message View (flex-1)
- Single column for mobile with slide-in navigation

**Container Strategy:**
- Full viewport height (h-screen) with no scroll on main container
- Independent scroll regions for chat list and message area
- Fixed header and input areas

## Component Library

### Navigation & Sidebar
**Left Sidebar (280px fixed):**
- User profile section at top: Avatar (40px circle) + Name + Status
- Search bar: h-10 with rounded-lg, icon left-aligned
- Navigation items: Chat list, Contacts, Settings, Archived
- Each nav item: h-12, px-4, flex items-center, gap-3
- Active state: subtle background treatment

### Chat List Panel (360px)
**List Item Structure:**
- Height: h-16 per chat item
- Avatar: 48px circle, positioned left
- Content area: flex-1 with padding px-3
- Two-line layout: Name (top, truncate) + Last message preview (bottom, text-sm, truncate)
- Metadata right-aligned: Timestamp (top) + Unread badge (bottom)
- Unread badge: h-5, min-w-5, rounded-full, centered text

**Search/Filter Bar:**
- Fixed at top, h-12
- Full-width input with search icon
- Sticky positioning

### Message View (Main Content Area)

**Chat Header (Fixed Top):**
- Height: h-16
- Contact info: Avatar (40px) + Name + Online status
- Action buttons right-aligned: Search, Call, More (each w-10 h-10)
- Border bottom for separation

**Message Thread (Scrollable):**
- Padding: px-6 py-4
- Messages grouped by sender with spacing
- Sent messages: align-right, max-w-md
- Received messages: align-left, max-w-md
- Message bubble padding: px-4 py-2, rounded-2xl
- Timestamp below bubble: text-xs, spacing mt-1
- Read receipts: double checkmark icons (Heroicons)

**Message Composition (Fixed Bottom):**
- Height: auto, min-h-14
- Input area: flex-1, auto-expanding textarea (max 5 lines)
- Left icons: Attach (paperclip), Emoji - each w-10 h-10
- Send button: w-10 h-10, circular, right-aligned
- Padding: p-3

### Status Indicators
- Online: small circle indicator (w-3 h-3) next to avatar
- Typing indicator: three animated dots
- Message status: Single check (sent), Double check (delivered), Double check filled (read)
- All using Heroicons via CDN

### Search & Filtering
- Global search overlay: full-screen modal on activation
- Results grouped by: Messages, Contacts, Groups
- Each result: h-14, clickable, shows context snippet
- Highlighted search terms within results

### Modal & Overlays
**Contact/Group Info Panel:**
- Slide-in from right: w-96
- Header with close button
- Scrollable content area
- Action buttons at bottom

**Settings Panel:**
- Full sidebar replacement pattern
- Back button returns to main view
- Organized sections with h-12 clickable items
- Toggle switches for preferences (w-11 h-6)

## Interaction Patterns

**Message Sending:**
- Enter key sends (Shift+Enter for new line)
- Instant local echo with pending state
- Smooth scroll-to-bottom on send

**Chat Selection:**
- Click highlights entire chat row
- Smooth transition when switching chats
- Previous chat unloads gracefully

**Search:**
- Debounced input (300ms)
- Real-time filtering of chat list
- Clear button appears when typing

**Scroll Behavior:**
- Infinite scroll for message history (load on scroll up)
- Auto-scroll to bottom on new message
- "Jump to latest" button appears when scrolled up

## Accessibility & Forms
- All interactive elements: min-h-10 for touch targets
- Focus states: visible outline (ring-2) on all interactive elements
- Input fields: Clear labels, proper ARIA attributes
- Keyboard navigation: Tab order follows visual flow
- Screen reader: Announce new messages, status changes

## Animations
**Minimal, Purposeful Only:**
- Message send: subtle fade-in (150ms)
- Chat selection: background transition (100ms)
- Typing indicator: pulse animation
- No scroll animations or decorative effects

## Images
No hero images required. This is a functional application.

**Avatar System:**
- Default avatars: Initials on solid background (generated from name)
- User avatars: Circular crop, 40px (list), 48px (chat item), 120px (profile)
- Use placeholder service or generate programmatically

**Media in Messages:**
- Image thumbnails: max-w-xs, rounded-lg, clickable for full view
- File attachments: Icon + filename + size display