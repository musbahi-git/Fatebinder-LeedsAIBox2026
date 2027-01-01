use fatebinder_server::world::chunk::{Chunk, CHUNK_SIZE};

fn count(cx: i32, cy: i32, cz: i32) -> (usize, usize, usize) {
    let c = Chunk::generate(cx, cy, cz);
    let mut t = (0, 0, 0);
    for x in 0..CHUNK_SIZE {
        for y in 0..CHUNK_SIZE {
            for z in 0..CHUNK_SIZE {
                let v = c.get_voxel(x, y, z).unwrap();
                if v.solid { t.0 += 1; }
                if v.ore { t.1 += 1; }
                if v.gem { t.2 += 1; }
            }
        }
    }
    t
}

#[test]
fn generation_is_stable() {
    let a = Chunk::generate(2, 3, 4);
    let b = Chunk::generate(2, 3, 4);
    for x in 0..CHUNK_SIZE {
        for y in 0..CHUNK_SIZE {
            for z in 0..CHUNK_SIZE {
                let (p, q) = (a.get_voxel(x, y, z).unwrap(), b.get_voxel(x, y, z).unwrap());
                assert_eq!(p.solid, q.solid);
                assert_eq!(p.ore, q.ore);
                assert_eq!(p.gem, q.gem);
            }
        }
    }
}

#[test]
fn ore_sits_on_open_faces() {
    // Ore buried where nothing can be seen or reached is not playable: the player
    // has no way to know where to dig. Every ore voxel should touch open air.
    let c = Chunk::generate(0, 2, 0);
    let mut checked = 0;
    for x in 0..CHUNK_SIZE {
        for y in 0..CHUNK_SIZE {
            for z in 0..CHUNK_SIZE {
                let v = c.get_voxel(x, y, z).unwrap();
                if !(v.ore || v.gem) { continue; }
                checked += 1;
                let mut exposed = false;
                for (dx, dy, dz) in [(1i32, 0i32, 0i32), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)] {
                    let nx = x as i32 + dx;
                    let ny = y as i32 + dy;
                    let nz = z as i32 + dz;
                    // Neighbours outside the chunk are judged by the same field.
                    let solid = if nx < 0 || ny < 0 || nz < 0 || nx >= 16 || ny >= 16 || nz >= 16 {
                        true
                    } else {
                        c.get_voxel(nx as usize, ny as usize, nz as usize).unwrap().solid
                    };
                    if !solid { exposed = true; }
                }
                assert!(exposed, "ore at {:?} is buried", (x, y, z));
            }
        }
    }
    assert!(checked > 0, "spawn chunk should hold ore");
}

#[test]
fn spawn_chunk_has_ore_in_reach() {
    let (_, ore, gem) = count(0, 2, 0);
    assert!(ore + gem >= 3, "spawn chunk needs enough ore to reach a first fate");
}
