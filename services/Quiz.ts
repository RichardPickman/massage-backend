import mongoose from "mongoose";
import { pageRange, type PageQuery } from "../helpers/pagination";
import quizModel from "../model/schemes/Quiz";
import { isNewFor } from "../helpers/novelty";
import Question from "./Question";

class QuizService {
  async create(props: Record<any, any>) {
    const questionPromises = props.questions.map((questionId: string) =>
      Question.find(questionId)
    );

    const questions = await Promise.all(questionPromises).then((result) =>
      result.map((question) => (question ? question._id : null))
    );

    // The controller supplies the signed-in user. Dropping it here left every
    // quiz ownerless, so the ownership checks could never pass for its author.
    const createQuiz = await new quizModel({
      questions: questions,
      title: props.title,
      author: props.author,
    }).save();

    const createdQuiz = await this.find(createQuiz._id);

    return createdQuiz;
  }

  async delete(id: string) {
    const removeQuiz = await quizModel.deleteOne({ _id: id });

    return removeQuiz;
  }

  async update(id: string, props: Record<string, unknown>) {
    // No callback here: in Mongoose 6 passing one executes the query eagerly, and
    // awaiting the same query afterwards throws "Query was already executed" —
    // the write landed, the endpoint answered 500.
    const updateQuiz = quizModel.findOneAndUpdate({ _id: id }, { ...props }, { new: true });

    return updateQuiz;
  }

  /** One quiz with the novelty flag, for the reader opening it directly. */
  async findForReader(id: string, seenAt: Date | null) {
    const quiz = await this.find(id);

    if (!quiz) {
      return undefined;
    }

    return { ...quiz, isNew: isNewFor(quiz.createdAt, seenAt) };
  }

  async find(id: mongoose.Types.ObjectId | string) {
    const quiz = await quizModel
      .findOne({ _id: id })
      .populate("questions")
      .exec();

    return quiz?.toObject();
  }

  // The quiz schema has no timestamps, so `_id` is the only ordering that
  // reflects insertion order and does not shuffle between two requests.
  async findPage(query: PageQuery) {
    const total = await quizModel.countDocuments({});
    const range = pageRange(query, total);

    const quizzes = await quizModel
      .find({})
      .sort({ _id: -1 })
      .skip(range.skip)
      .limit(query.limit);

    return {
      items: quizzes,
      total,
      page: range.page,
      limit: query.limit,
      pages: range.pages,
    };
  }
}

const Quiz = new QuizService();

export default Quiz;
