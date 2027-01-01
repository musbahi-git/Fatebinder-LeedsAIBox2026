use serde::{Deserialize, Serialize};
use noise::{NoiseFn, Perlin};



// Cave generation using procedural voxel and perlin noise.
// higher density = more solid voxels
// cave networks created sequentially
// ore and gems have much rarer densities


#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct Voxel {
	pub solid: bool,
	pub ore: bool,
	pub gem: bool,
}

impl Voxel {

// Defines voxel type and checks for voxel components (ore/gem)
	pub fn empty() -> Self {
		Self 
		{
			solid: false,
			ore: false,
			gem: false,
		}
	}

	pub fn wall() -> Self {
		Self
		{
			solid: true,
			ore: false,
			gem: false,
		}
	}

	pub fn ore() -> Self {
		Self
		{
			solid: true,
			ore: true,
			gem: false,
		}
	}

	pub fn gem() -> Self {
		Self
		{
			solid: true,
			ore: false,
			gem: true,
		}
	}
}
// defining chunk size

pub const CHUNK_SIZE: usize = 16;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Chunk {
	pub x: i32,
	pub y: i32,
	pub z: i32,
	pub voxels: [[[Voxel; CHUNK_SIZE]; CHUNK_SIZE]; CHUNK_SIZE],

}

// Deterministic value in [0,1) for a world position. Keeps ore placement stable
// between requests so a chunk looks the same every time it is generated.
fn scatter(wx: i32, wy: i32, wz: i32, salt: u32) -> f64 {
	let mut h = (wx as u32)
		.wrapping_mul(0x9E37_79B1)
		^ (wy as u32).wrapping_mul(0x85EB_CA77)
		^ (wz as u32).wrapping_mul(0xC2B2_AE3D)
		^ salt;
	h ^= h >> 15;
	h = h.wrapping_mul(0x2545_F491);
	h ^= h >> 13;
	(h as f64) / (u32::MAX as f64)
}

impl Chunk {
	pub fn generate(x: i32, y:i32, z:i32) -> Self {

	// FIXING THE SEED FOR WORLD GEN SO WE CAN REPEAT SPECIFIC PLAYTHRUS, MAY CHANGE FOR RELEASE
		let perlin = Perlin::new(42); 
		let mut voxels = [[[Voxel::empty(); CHUNK_SIZE]; CHUNK_SIZE]; CHUNK_SIZE];




		// A voxel is rock where the field is dense enough. Ore shows up as seams on
		// rock faces that meet open air, so it can be seen and mined from outside.
		// Burying it in the densest cores left it invisible and effectively
		// unreachable, since there is no way to know where to dig.
		let density_at = |wx: i32, wy: i32, wz: i32| -> f64 {
			perlin.get([wx as f64 / 32.0, wy as f64 / 32.0, wz as f64 / 32.0])
		};
		const SOLID: f64 = 0.3;
		const ORE_CHANCE: f64 = 0.14;
		const GEM_SHARE: f64 = 0.18;

		for lx in 0..CHUNK_SIZE {
			for ly in 0..CHUNK_SIZE {
				for lz in 0..CHUNK_SIZE {
					let wx = x * CHUNK_SIZE as i32 + lx as i32;
					let wy = y * CHUNK_SIZE as i32 + ly as i32;
					let wz = z * CHUNK_SIZE as i32 + lz as i32;
					let density = density_at(wx, wy, wz);

					if density <= SOLID {
						voxels[lx][ly][lz] = Voxel::empty();
						continue;
					}

					let mut exposed = false;
					for (dx, dy, dz) in [
						(1, 0, 0), (-1, 0, 0),
						(0, 1, 0), (0, -1, 0),
						(0, 0, 1), (0, 0, -1),
					] {
						if density_at(wx + dx, wy + dy, wz + dz) <= SOLID {
							exposed = true;
							break;
						}
					}

					voxels[lx][ly][lz] = if exposed && scatter(wx, wy, wz, 0x1234_5678) < ORE_CHANCE {
						if scatter(wx, wy, wz, 0x9E37_79B9) < GEM_SHARE {
							Voxel::gem()
						} else {
							Voxel::ore()
						}
					} else {
						Voxel::wall()
					};
				}
			}
		}

		Self { x, y, z, voxels }
	}

	pub fn get_voxel(&self, x: usize, y: usize, z: usize) -> Option<Voxel> {
	if x < CHUNK_SIZE && y < CHUNK_SIZE && z < CHUNK_SIZE {
		Some(self.voxels[x][y][z])
	} else {
		None
	}
}
pub fn set_voxel(&mut self, x: usize, y: usize, z: usize, voxel: Voxel) -> bool {
	if x < CHUNK_SIZE && y < CHUNK_SIZE && z < CHUNK_SIZE {
		self.voxels[x][y][z] = voxel;
		true
		} else {
		false
		}
	}
}

pub struct ChunkManager {
	chunks: std::collections::HashMap<(i32, i32, i32), Chunk>,
}

impl ChunkManager {
	pub fn new() -> Self {
		Self {
			chunks: std::collections::HashMap::new(),
		}
	}

	pub fn get_or_generate(&mut self, x: i32, y:i32, z: i32) -> &Chunk {
		
		self.chunks

			.entry((x, y, z))
			.or_insert_with(|| Chunk::generate(x,y,z))
	}

	pub fn get_mut(&mut self, x: i32, y: i32, z: i32) -> Option<&mut Chunk> {
	
				self.chunks.get_mut(&(x, y, z))
	
		}
}
