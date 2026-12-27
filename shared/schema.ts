import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  varchar,
  timestamp,
  boolean,
  integer,
  json,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { validatePasswordStrength } from "./password-policy";

export const sessions = pgTable("session", {
  sid: varchar("sid").notNull().primaryKey(),
  sess: json("sess").notNull(),
  expire: timestamp("expire", { precision: 6 }).notNull(),
}, table => [index("IDX_session_expire").on(table.expire)]);

export const users = pgTable("users", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull().default(""),
  avatarUrl: text("avatar_url"),
  status: text("status").notNull().default("offline"),
  lastSeen: timestamp("last_seen").defaultNow(),
  isPrivate: boolean("is_private").notNull().default(false),
  matreonkaBalance: integer("matreonka_balance").notNull().default(0),
  nameColor: text("name_color"),
  nameEmoji: text("name_emoji"),
  phone: text("phone"),
  phoneVisible: boolean("phone_visible").notNull().default(false),
  hideOnlineStatus: boolean("hide_online_status").notNull().default(false),
  showLastSeen: boolean("show_last_seen").notNull().default(true),
  isGuest: boolean("is_guest").notNull().default(false),
  isBanned: boolean("is_banned").notNull().default(false),
  passwordIsStrong: boolean("password_is_strong").notNull().default(false),
  encryptionPublicKey: text("encryption_public_key"),
});

export const chats = pgTable("chats", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  name: text("name"),
  isGroup: boolean("is_group").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  lastMessageAt: timestamp("last_message_at").defaultNow(),
  description: text("description"),
  adminId: text("admin_id"),
  groupAvatarUrl: text("group_avatar_url"),
});

export const messages = pgTable("messages", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  chatId: varchar("chat_id")
    .notNull()
    .references(() => chats.id),
  senderId: varchar("sender_id")
    .notNull()
    .references(() => users.id),
  content: text("content").notNull(),
  status: text("status").notNull().default("sent"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  imageUrl: text("image_url"),
  style: text("style"),
  forwardedFromName: text("forwarded_from_name"),
  audioUrl: text("audio_url"),
  pollData: text("poll_data"),
  stickerPackData: text("sticker_pack_data"),
  stickerData: text("sticker_data"),
  encryptionData: text("encryption_data"),
  clientMessageId: text("client_message_id"),
  replyToId: text("reply_to_id"),
  replyToContent: text("reply_to_content"),
  replyToSenderName: text("reply_to_sender_name"),
});

export const stickerPacks = pgTable("sticker_packs", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  ownerId: varchar("owner_id")
    .notNull()
    .references(() => users.id),
  name: text("name").notNull(),
  authorId: varchar("author_id").references(() => users.id),
  authorName: text("author_name"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const stickers = pgTable("stickers", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  packId: varchar("pack_id")
    .notNull()
    .references(() => stickerPacks.id, { onDelete: "cascade" }),
  imageUrl: text("image_url").notNull(),
  emoji: text("emoji"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const chatMembers = pgTable("chat_members", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  chatId: varchar("chat_id")
    .notNull()
    .references(() => chats.id),
  userId: varchar("user_id")
    .notNull()
    .references(() => users.id),
  unreadCount: varchar("unread_count").notNull().default("0"),
  isArchived: boolean("is_archived").notNull().default(false),
  joinedAt: timestamp("joined_at").defaultNow().notNull(),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  lastSeen: true,
  passwordHash: true,
  status: true,
  isPrivate: true,
  matreonkaBalance: true,
  hideOnlineStatus: true,
  showLastSeen: true,
});

export const registerSchema = z.object({
  username: z
    .string()
    .min(3, "Минимум 3 символа")
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, "Только буквы, цифры и _"),
  displayName: z.string().min(1, "Введите имя").max(50),
  password: z.string().min(12, "Пароль должен содержать от 12 до 16 символов").max(16, "Пароль должен содержать от 12 до 16 символов"),
}).superRefine((data, ctx) => {
  const error = validatePasswordStrength(data.password, [data.username, data.displayName]);
  if (error) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['password'], message: error });
  }
});

export const loginSchema = z.object({
  username: z.string().min(1, "Введите логин"),
  password: z.string().min(1, "Введите пароль"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export const insertChatSchema = createInsertSchema(chats).omit({
  id: true,
  createdAt: true,
  lastMessageAt: true,
});

export const insertMessageSchema = createInsertSchema(messages)
  .omit({
    id: true,
    createdAt: true,
  })
  .extend({
    imageUrl: z.string().optional().nullable(),
    style: z.string().optional().nullable(),
    forwardedFromName: z.string().optional().nullable(),
    audioUrl: z.string().optional().nullable(),
    pollData: z.string().optional().nullable(),
    stickerPackData: z.string().optional().nullable(),
    stickerData: z.string().optional().nullable(),
    encryptionData: z.string().optional().nullable(),
    clientMessageId: z.string().max(100).optional().nullable(),
    replyToId: z.string().optional().nullable(),
    replyToContent: z.string().optional().nullable(),
    replyToSenderName: z.string().optional().nullable(),
  });

export const insertChatMemberSchema = createInsertSchema(chatMembers).omit({
  id: true,
  joinedAt: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export type InsertChat = z.infer<typeof insertChatSchema>;
export type Chat = typeof chats.$inferSelect;

export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messages.$inferSelect;
export type StickerPack = typeof stickerPacks.$inferSelect;
export type Sticker = typeof stickers.$inferSelect;
export type StickerPackAuthor = Pick<User, 'id' | 'username' | 'displayName' | 'avatarUrl' | 'nameColor' | 'nameEmoji'>;
export type StickerPackWithStickers = StickerPack & {
  stickers: Sticker[];
  author?: StickerPackAuthor;
};

export type InsertChatMember = z.infer<typeof insertChatMemberSchema>;
export type ChatMember = typeof chatMembers.$inferSelect;

export type ChatWithDetails = Chat & {
  lastMessage?: Message;
  otherUser?: User;
  members?: Omit<User, "passwordHash">[];
  unreadCount: number;
  isArchived: boolean;
};

export type MessageWithSender = Message & {
  sender: User;
};

export type MessageSearchResult = Pick<Message, "id" | "chatId" | "senderId" | "content" | "createdAt"> & {
  sender: Pick<User, "id" | "username" | "displayName" | "avatarUrl" | "nameColor" | "nameEmoji">;
  chatName: string | null;
  chatIsGroup: boolean;
  chatIsArchived: boolean;
};
