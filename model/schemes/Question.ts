import mongoose from "mongoose";
import { Schema } from "mongoose";

export const questionSchema = new Schema({
  question: String,
  answers: [Object],
  correctAnswers: [String],
  img: String,
  // Whether the student picks one answer or every correct one. Questions stored
  // before this field existed have no value and are read as "single", which is
  // what they were written as; nothing is migrated.
  type: {
    type: String,
    enum: ["single", "multiple"],
    default: "single",
  },
});

const questionModel = mongoose.model("questions", questionSchema);

export default questionModel;
