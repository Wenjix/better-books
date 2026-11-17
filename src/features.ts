/**
 * Parts of the build that are finished but not yet let out.
 *
 * Each is a plain constant: change it here, rebuild, and it is on for every
 * reader. A part that is off costs a reader nothing: its files are not
 * fetched and its code does nothing.
 */

/**
 * The walk-in: inside a plate that has a clip, a plaque offers to step past
 * the frame, and a world model's clip carries the painting on from there.
 *
 * Off until the clip has been checked in a headset. To see it meanwhile,
 * without a rebuild: ?walkin=1 offers it for one visit, and
 * ?state=walkin&loop=1 goes straight to the clip and keeps it going round.
 */
export const FEATURE_WALKIN = false;
