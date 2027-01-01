// Defining a player struct so we can send it as json to the clients

use serde::{Serialize, Deserialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Player {
	pub id: Uuid,
	pub name: String,
	/// The same from one visit to the next, so a block can last.
	pub tag: String,
	pub position: [f32; 3],
	pub rotation: [f32; 2],
	pub health: u32,
	pub ore_count: u32,
}

impl Player {
	pub fn new(id: Uuid, name: String, tag: String) -> Self {
		Self {
			id,
			name,
			tag,
			position: [0.0, 32.0, 0.0],
			rotation: [0.0, 0.0],
			health: 100,
			ore_count: 0,
		}
	}
}
