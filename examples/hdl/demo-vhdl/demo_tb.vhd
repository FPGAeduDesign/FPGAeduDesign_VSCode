library ieee;
use ieee.std_logic_1164.all;

entity demo_tb is end entity;
architecture test of demo_tb is
    signal clk : std_logic := '0';
    signal led : std_logic;
begin
    clk <= not clk after 5 ns;
    dut : entity work.demo_top generic map (TICK_CYCLES => 2) port map (clk => clk, led => led);
    process
    begin
        for edge in 1 to 24 loop
            wait until rising_edge(clk);
            wait for 1 ns;
            if (((edge - 1) / 2) mod 3) = 1 then
                assert led = '1' report "LED incorrecto" severity failure;
            else
                assert led = '0' report "LED incorrecto" severity failure;
            end if;
        end loop;
        report "PASS: 24 flancos verificados";
        std.env.stop;
        wait;
    end process;
end architecture;
