import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

function httpError(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(_input: unknown) {
  if (!_input || typeof _input !== 'object') {
    throw httpError('Valid activity data is required', 400);
  }

  const input = _input as { userId?: unknown; teamId?: unknown; type?: unknown; minutes?: unknown };
  const { userId, teamId, type, minutes } = input;

  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || typeof type !== 'string'
    || !type.trim()
    || typeof minutes !== 'number'
    || !Number.isFinite(minutes)
    || minutes <= 0
  ) {
    throw httpError('Valid userId, teamId, type, and minutes are required', 400);
  }

  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(teamId)) {
    throw httpError('Invalid activity references', 400);
  }

  const [user, team] = await Promise.all([
    User.findById(userId).select('_id').lean(),
    Team.findById(teamId).select('_id').lean(),
  ]);
  if (!user || !team) {
    throw httpError('Activity references must identify existing records', 404);
  }

  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(_input: unknown) {
  if (!_input || typeof _input !== 'object') {
    throw httpError('Valid team data is required', 400);
  }

  const input = _input as { name?: unknown; mascot?: unknown; members?: unknown };
  if (typeof input.name !== 'string' || !input.name.trim()) {
    throw httpError('A team name is required', 400);
  }
  if (typeof input.mascot !== 'string' || !input.mascot.trim()) {
    throw httpError('A team mascot is required', 400);
  }

  const memberIds = input.members === undefined ? [] : input.members;
  if (!Array.isArray(memberIds)) {
    throw httpError('Team members must be an array', 400);
  }
  if (memberIds.some((memberId) => typeof memberId !== 'string' || !mongoose.isValidObjectId(memberId))) {
    throw httpError('Team member IDs must be valid object IDs', 400);
  }

  const uniqueMemberIds = [...new Set(memberIds as string[])];
  const members = await User.find({ _id: { $in: uniqueMemberIds } }).select('_id').lean();
  if (members.length !== uniqueMemberIds.length) {
    throw httpError('All team members must identify existing users', 404);
  }

  const team = await Team.create({
    name: input.name.trim(),
    mascot: input.mascot.trim(),
    members: uniqueMemberIds,
  });
  await Promise.all(uniqueMemberIds.map((memberId) =>
    User.updateOne({ _id: memberId }, { $set: { team: team._id } }),
  ));
  return team;
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
  ]);
  const teamIds = totals.map((entry: { _id: mongoose.Types.ObjectId }) => entry._id);
  const teams = await Team.find({ _id: { $in: teamIds } }).select('_id name').lean();
  const teamNames = new Map(teams.map((team) => [team._id.toString(), team.name]));

  return totals
    .map((entry: { _id: mongoose.Types.ObjectId; totalPoints: number }) => ({
      teamName: teamNames.get(entry._id.toString()) ?? '',
      totalPoints: entry.totalPoints,
    }))
    .filter((entry: { teamName: string }) => entry.teamName)
    .sort((left: { totalPoints: number }, right: { totalPoints: number }) => right.totalPoints - left.totalPoints)
    .map((entry: { teamName: string; totalPoints: number }, index: number) => ({
      ...entry,
      rank: index + 1,
    }));
}

export async function suggestWorkouts(_userEmail: string) {
  if (typeof _userEmail !== 'string' || !_userEmail.trim()) {
    throw httpError('A user email is required', 400);
  }

  const email = decodeURIComponent(_userEmail).trim().toLowerCase();
  const user = await User.findOne({ email }).lean();
  if (!user) {
    throw httpError('User not found', 404);
  }

  const recentActivity = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
  let focus = typeof user.fitnessGoal === 'string' ? user.fitnessGoal : '';

  if (recentActivity?.type) {
    const type = recentActivity.type.toLowerCase();
    if (type === 'run' || type === 'walk' || type === 'cycle') {
      focus = 'endurance';
    } else if (type === 'strength') {
      focus = 'strength';
    }
  }

  const workout = await Workout.findOne({ focus }).lean();
  const fallback = workout ? workout : await Workout.findOne().lean();
  if (!fallback) {
    return [];
  }

  const reason = recentActivity?.type
    ? `Recommended for your recent ${recentActivity.type} activity`
    : `Recommended for your ${focus || 'current'} fitness goal`;

  return [{ ...fallback, reason }];
}

export { User };
