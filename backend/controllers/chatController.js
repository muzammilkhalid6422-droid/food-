import mongoose from "mongoose";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import User from "../models/User.js";
import { sellerFilter } from "./restaurantController.js";

export function participantFilter(user, id) {
  return { ...(id ? { _id: id } : {}), [user.isAdmin ? "seller" : "customer"]: user._id };
}
export async function listConversations(req, res) {
  try {
    const rows = await Conversation.find(participantFilter(req.user)).populate("customer", "name").populate("seller", "name").sort({ updatedAt: -1 }).lean();
    res.json(rows);
  } catch { res.status(500).json({ message: "Could not load conversations" }); }
}
export async function startConversation(req, res) {
  if (req.user.isAdmin) return res.status(403).json({ message: "Only customers can start a conversation" });
  const { sellerId } = req.body;
  if (!mongoose.isValidObjectId(sellerId)) return res.status(400).json({ message: "Invalid restaurant" });
  try {
    if (!await User.exists({ ...sellerFilter, _id: sellerId })) return res.status(404).json({ message: "Restaurant not found" });
    const filter = { customer: req.user._id, seller: sellerId };
    let conversation;
    try { conversation = await Conversation.findOneAndUpdate(filter, { $setOnInsert: filter }, { upsert: true, new: true }); }
    catch (error) { if (error.code !== 11000) throw error; conversation = await Conversation.findOne(filter); }
    res.json(conversation);
  } catch { res.status(500).json({ message: "Could not start conversation" }); }
}
export async function conversationAccess(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid conversation" });
  try {
    req.conversation = await Conversation.findOne(participantFilter(req.user, req.params.id));
    if (!req.conversation) return res.status(404).json({ message: "Conversation not found" });
    next();
  } catch { res.status(500).json({ message: "Could not open conversation" }); }
}
export async function listMessages(req, res) {
  const before = req.query.before;
  if (before && !mongoose.isValidObjectId(before)) return res.status(400).json({ message: "Invalid message cursor" });
  try {
    const rows = await Message.find({ conversation: req.conversation._id, ...(before ? { _id: { $lt: before } } : {}) }).sort({ _id: -1 }).limit(50).lean();
    res.json(rows.reverse());
  } catch { res.status(500).json({ message: "Could not load messages" }); }
}
export async function sendMessage(req, res) {
  const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
  if (!text || text.length > 2000) return res.status(400).json({ message: "Message must contain 1–2000 characters" });
  try {
    const otherId = req.user.isAdmin ? req.conversation.customer : req.conversation.seller;
    if (!await User.exists({ _id: otherId, status: "Active" })) return res.status(403).json({ message: "This participant is unavailable" });
    const message = await Message.create({ conversation: req.conversation._id, sender: req.user._id, text });
    await Conversation.updateOne({ _id: req.conversation._id }, { $set: { updatedAt: new Date() } });
    res.status(201).json(message);
  } catch { res.status(500).json({ message: "Could not send message" }); }
}
